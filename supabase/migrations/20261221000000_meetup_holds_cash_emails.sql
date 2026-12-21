-- FLL APPAREL — migration: meetup payment mode, cash meetups, delivery balance, lookups
-- Run this whole file in the Supabase SQL Editor. It is safe to run more than once.
--
-- Already in the project (this migration does not drop or rewrite them):
--   * public.orders.meetup_payment_mode  text, null or 'cash' / 'online'
--   * public.orders.held_at              timestamptz
--   * public.order_email_logs            (id, order_id, event_key, recipient_email, status, sent_at,
--                                         unique (order_id, event_key)), RLS on, no public policies
--
-- What this file adds or replaces:
--   * Every function below is DROPPED first (all existing overloads, whatever
--     their signatures are), then created fresh — all inside this one
--     transaction. If any statement fails, nothing changes and your old
--     functions stay exactly as they were.
--   * orders.balance_payment_method, orders.balance_paid_at        (new, nullable)
--   * public._assert_admin()                                        (internal guard)
--   * public.create_order(...)                                      (new p_meetup_payment_mode, email required)
--   * public.lookup_order(p_order_code, p_phone)
--   * public.hold_order_for_meetup(p_order_id)                      (now sets held_at = now())
--   * public.confirm_order_payment(p_order_id, p_payment_method)
--   * public.complete_cash_meetup_order(p_order_id)                 (new)
--   * public.complete_local_delivery_order(p_order_id, p_payment_method) (new)
--   * public.cancel_order(p_order_id, p_restock)                    (safer guards, never double-restocks)

begin;

-- ---------------------------------------------------------------------------
-- 0. Drop every function this file rewrites — all overloads, any signature.
--    Runs in the same transaction as the creates below, so a failure anywhere
--    rolls the drops back too. No CASCADE: a real dependency stops the run.
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        '_assert_admin',
        'create_order',
        'lookup_order',
        'hold_order_for_meetup',
        'confirm_order_payment',
        'complete_cash_meetup_order',
        'complete_local_delivery_order',
        'cancel_order'
      )
  loop
    execute format('drop function if exists %I.%I(%s)', r.nspname, r.proname, r.args);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Small, non-destructive column additions
-- ---------------------------------------------------------------------------
alter table public.orders add column if not exists meetup_payment_mode text;
alter table public.orders add column if not exists held_at timestamptz;
alter table public.orders add column if not exists balance_payment_method text;
alter table public.orders add column if not exists balance_paid_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.orders'::regclass
      and conname = 'orders_meetup_payment_mode_check'
  ) then
    alter table public.orders
      add constraint orders_meetup_payment_mode_check
      check (meetup_payment_mode is null or meetup_payment_mode in ('cash', 'online'));
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Internal guard: admin only
-- ---------------------------------------------------------------------------
create or replace function public._assert_admin()
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public._assert_admin() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. create_order — public checkout
--    Adds p_meetup_payment_mode (saved only for local_meetup), requires a valid
--    customer_email. Option A: checks stock - held_qty, creates pending_payment,
--    does NOT deduct stock.
-- ---------------------------------------------------------------------------
create or replace function public.create_order(
  p_customer_name text,
  p_customer_phone text,
  p_fulfillment_type text,
  p_items jsonb,
  p_customer_email text default null,
  p_shipping_address text default null,
  p_notes text default null,
  p_language text default 'en',
  p_meetup_payment_mode text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := btrim(coalesce(p_customer_name, ''));
  v_phone text := btrim(coalesce(p_customer_phone, ''));
  v_email text := lower(btrim(coalesce(p_customer_email, '')));
  v_fulfillment text := btrim(coalesce(p_fulfillment_type, ''));
  v_meetup_mode text := nullif(lower(btrim(coalesce(p_meetup_payment_mode, ''))), '');
  v_language text := case when lower(btrim(coalesce(p_language, ''))) = 'es' then 'es' else 'en' end;
  v_item jsonb;
  v_product public.products%rowtype;
  v_variant public.product_variants%rowtype;
  v_qty integer;
  v_lines jsonb := '[]'::jsonb;
  v_subtotal numeric(10,2) := 0;
  v_shipping numeric(10,2) := 0;
  v_total numeric(10,2);
  v_due numeric(10,2);
  v_balance numeric(10,2);
  v_code text;
  v_id uuid := gen_random_uuid();
  v_created timestamptz := now();
  v_items jsonb;
begin
  if v_name = '' then
    raise exception 'Full name is required.';
  end if;
  if v_phone = '' then
    raise exception 'Phone number is required.';
  end if;
  if v_email = '' then
    raise exception 'Email address is required.';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email address.';
  end if;

  if v_fulfillment not in ('shipping', 'local_delivery', 'local_meetup') then
    raise exception 'Unknown fulfillment type.';
  end if;

  if v_fulfillment = 'local_meetup' then
    if v_meetup_mode is not null and v_meetup_mode not in ('cash', 'online') then
      raise exception 'Unknown meetup payment mode.';
    end if;
  else
    -- Saved only when the fulfillment type is local_meetup.
    v_meetup_mode := null;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Your bag is empty.';
  end if;

  -- Lines aggregated per product + size so the stock check is exact.
  for v_item in
    select jsonb_build_object(
             'product_id', s.product_id,
             'size', s.size,
             'quantity', sum(s.quantity)::integer
           )
    from (
      select btrim(coalesce(e.value ->> 'product_id', '')) as product_id,
             btrim(coalesce(e.value ->> 'size', '')) as size,
             coalesce((e.value ->> 'quantity')::integer, 0) as quantity
      from jsonb_array_elements(p_items) as e(value)
    ) s
    group by s.product_id, s.size
  loop
    v_qty := (v_item ->> 'quantity')::integer;
    if (v_item ->> 'product_id') = '' or (v_item ->> 'size') = '' or v_qty is null or v_qty < 1 then
      raise exception 'Invalid item in bag.';
    end if;

    select * into v_product from public.products where id = (v_item ->> 'product_id');
    if not found or not v_product.is_active then
      raise exception 'This item is no longer available: %', v_item ->> 'product_id';
    end if;

    select * into v_variant
      from public.product_variants
      where product_id = v_product.id and size = (v_item ->> 'size');
    if not found then
      raise exception '% is not available in size %.', v_product.title, v_item ->> 'size';
    end if;
    if (v_variant.stock - v_variant.held_qty) < v_qty then
      raise exception 'Not enough stock for % (size %): only % left.',
        v_product.title, v_item ->> 'size', greatest(v_variant.stock - v_variant.held_qty, 0);
    end if;

    v_subtotal := v_subtotal + round(v_product.price * v_qty, 2);
    v_lines := v_lines || jsonb_build_object(
      'product_id', v_product.id,
      'product_title', v_product.title,
      'image_url', v_product.images[1],
      'size', v_item ->> 'size',
      'quantity', v_qty,
      'unit_price', v_product.price,
      'line_total', round(v_product.price * v_qty, 2)
    );
  end loop;

  -- US Shipping: $10 flat, full payment upfront.
  if v_fulfillment = 'shipping' then
    v_shipping := 10.00;
  end if;
  v_total := round(v_subtotal + v_shipping, 2);
  -- Local Delivery: 40% deposit now, 60% balance due at drop-off. Everything else: full amount.
  if v_fulfillment = 'local_delivery' then
    v_due := round(v_total * 0.40, 2);
  else
    v_due := v_total;
  end if;
  v_balance := round(v_total - v_due, 2);

  loop
    v_code := 'FLL-' || (
      select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::integer, 1), '')
      from generate_series(1, 4)
    );
    exit when not exists (select 1 from public.orders o where o.order_code = v_code);
  end loop;

  insert into public.orders (
    id, order_code, customer_name, customer_email, customer_phone,
    fulfillment_type, shipping_address, notes,
    subtotal, shipping_fee, total, amount_due_now, balance_due,
    status, stock_deducted, hold_active, language, meetup_payment_mode,
    created_at, updated_at
  ) values (
    v_id, v_code, v_name, v_email, v_phone,
    v_fulfillment,
    nullif(btrim(coalesce(p_shipping_address, '')), ''),
    nullif(btrim(coalesce(p_notes, '')), ''),
    v_subtotal, v_shipping, v_total, v_due, v_balance,
    'pending_payment', false, false, v_language, v_meetup_mode,
    v_created, v_created
  );

  insert into public.order_items (id, order_id, product_id, product_title, image_url, size, quantity, unit_price, line_total)
  select gen_random_uuid(), v_id, x.product_id, x.product_title, x.image_url, x.size, x.quantity, x.unit_price, x.line_total
  from jsonb_to_recordset(v_lines) as x(
    product_id text, product_title text, image_url text, size text, quantity integer, unit_price numeric, line_total numeric
  );

  select coalesce(
           jsonb_agg(
             jsonb_build_object(
               'id', oi.id,
               'product_id', oi.product_id,
               'product_title', oi.product_title,
               'image_url', oi.image_url,
               'size', oi.size,
               'quantity', oi.quantity,
               'unit_price', oi.unit_price,
               'line_total', oi.line_total
             )
             order by oi.product_title, oi.size
           ),
           '[]'::jsonb
         )
    into v_items
    from public.order_items oi
    where oi.order_id = v_id;

  return jsonb_build_object(
    'order_id', v_id,
    'order_code', v_code,
    'subtotal', v_subtotal,
    'shipping_fee', v_shipping,
    'total', v_total,
    'amount_due_now', v_due,
    'balance_due', v_balance,
    'status', 'pending_payment',
    'created_at', v_created,
    'items', v_items
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. lookup_order — public order tracking (Order ID + phone, no phone in any URL)
-- ---------------------------------------------------------------------------
create or replace function public.lookup_order(p_order_code text, p_phone text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_code text := upper(btrim(coalesce(p_order_code, '')));
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_items jsonb;
begin
  if v_code = '' or length(v_phone) < 7 then
    return null;
  end if;

  select * into v_order
    from public.orders o
   where upper(o.order_code) = v_code
     and right(regexp_replace(coalesce(o.customer_phone, ''), '[^0-9]', '', 'g'), 10) = right(v_phone, 10)
   limit 1;
  if not found then
    return null;
  end if;

  select coalesce(
           jsonb_agg(
             jsonb_build_object(
               'product_id', oi.product_id,
               'product_title', oi.product_title,
               'image_url', oi.image_url,
               'size', oi.size,
               'quantity', oi.quantity,
               'unit_price', oi.unit_price,
               'line_total', oi.line_total
             )
             order by oi.product_title, oi.size
           ),
           '[]'::jsonb
         )
    into v_items
    from public.order_items oi
    where oi.order_id = v_order.id;

  return jsonb_build_object(
    'order_code', v_order.order_code,
    'status', v_order.status,
    'fulfillment_type', v_order.fulfillment_type,
    'subtotal', v_order.subtotal,
    'shipping_fee', v_order.shipping_fee,
    'total', v_order.total,
    'amount_due_now', v_order.amount_due_now,
    'balance_due', v_order.balance_due,
    'tracking_number', v_order.tracking_number,
    'created_at', v_order.created_at,
    'updated_at', v_order.updated_at,
    'paid_at', v_order.paid_at,
    'items', v_items
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. hold_order_for_meetup — admin
--    Sets status meetup_hold, hold_active = true and held_at = now() in one
--    atomic update. Calling it again on an order already on hold is a no-op
--    (it keeps the original held_at and never holds the units twice).
-- ---------------------------------------------------------------------------
create or replace function public.hold_order_for_meetup(p_order_id uuid)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_item record;
  v_variant public.product_variants%rowtype;
begin
  perform public._assert_admin();

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.';
  end if;

  if v_order.fulfillment_type <> 'local_meetup' then
    raise exception 'Only local meetup orders can be placed on hold.';
  end if;
  if v_order.status = 'meetup_hold' then
    return v_order;
  end if;
  if v_order.status <> 'pending_payment' then
    raise exception 'Only unpaid orders can be placed on hold.';
  end if;

  for v_item in
    select product_id, size, sum(quantity)::integer as quantity, max(product_title) as title
    from public.order_items
    where order_id = p_order_id
    group by product_id, size
  loop
    select * into v_variant
      from public.product_variants
      where product_id = v_item.product_id and size = v_item.size
      for update;
    if not found then
      raise exception 'Size % of % is missing from stock.', v_item.size, v_item.title;
    end if;
    if (v_variant.stock - v_variant.held_qty) < v_item.quantity then
      raise exception 'Not enough stock to hold % (size %): only % left.',
        v_item.title, v_item.size, greatest(v_variant.stock - v_variant.held_qty, 0);
    end if;
    update public.product_variants
      set held_qty = held_qty + v_item.quantity
      where id = v_variant.id;
  end loop;

  update public.orders
    set status = 'meetup_hold',
        hold_active = true,
        held_at = now(),
        updated_at = now()
    where id = p_order_id
    returning * into v_order;

  return v_order;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. confirm_order_payment — admin
--    Deducts stock (releases held_qty if the order was on hold), records the
--    payment method, sets status paid. Works for pending_payment and meetup_hold.
-- ---------------------------------------------------------------------------
create or replace function public.confirm_order_payment(p_order_id uuid, p_payment_method text)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_item record;
  v_variant public.product_variants%rowtype;
  v_method text := btrim(coalesce(p_payment_method, ''));
begin
  perform public._assert_admin();

  if v_method = '' then
    raise exception 'Choose a payment method.';
  end if;
  if v_method not in ('Cash App', 'Zelle', 'Apple Cash', 'PayPal', 'Cash', 'Other') then
    raise exception 'Unknown payment method: %', v_method;
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.';
  end if;

  if v_order.status = 'cancelled' then
    raise exception 'This order is cancelled.';
  end if;
  if v_order.status = 'completed' then
    raise exception 'This order is already completed.';
  end if;
  if v_order.status = 'shipped' then
    raise exception 'This order is already shipped.';
  end if;
  if v_order.status = 'paid' or v_order.stock_deducted then
    raise exception 'Payment is already confirmed for this order.';
  end if;
  if v_order.status not in ('pending_payment', 'meetup_hold') then
    raise exception 'Payment cannot be confirmed in status %.', v_order.status;
  end if;

  for v_item in
    select product_id, size, sum(quantity)::integer as quantity, max(product_title) as title
    from public.order_items
    where order_id = p_order_id
    group by product_id, size
  loop
    select * into v_variant
      from public.product_variants
      where product_id = v_item.product_id and size = v_item.size
      for update;
    if not found then
      raise exception 'Size % of % is missing from stock.', v_item.size, v_item.title;
    end if;
    if v_variant.stock < v_item.quantity then
      raise exception 'Not enough stock for % (size %): only % left.', v_item.title, v_item.size, v_variant.stock;
    end if;
    update public.product_variants
      set stock = stock - v_item.quantity,
          held_qty = case
                       when v_order.hold_active or v_order.status = 'meetup_hold'
                         then greatest(held_qty - v_item.quantity, 0)
                       else held_qty
                     end
      where id = v_variant.id;
  end loop;

  update public.orders
    set status = 'paid',
        payment_method = v_method,
        paid_at = coalesce(paid_at, now()),
        stock_deducted = true,
        hold_active = false,
        held_at = null,
        updated_at = now()
    where id = p_order_id
    returning * into v_order;

  return v_order;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. complete_cash_meetup_order — admin
--    Cash local meetup in meetup_hold or ready_for_pickup. Deducts stock once,
--    records Cash, clears the balance and sets completed in ONE UPDATE on
--    public.orders, so the email webhook fires only once (event: completed).
-- ---------------------------------------------------------------------------
create or replace function public.complete_cash_meetup_order(p_order_id uuid)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_item record;
  v_variant public.product_variants%rowtype;
begin
  perform public._assert_admin();

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.';
  end if;

  if v_order.status = 'cancelled' then
    raise exception 'This order is cancelled.';
  end if;
  if v_order.status = 'completed' then
    raise exception 'This order is already completed.';
  end if;
  if v_order.fulfillment_type <> 'local_meetup' or v_order.meetup_payment_mode is distinct from 'cash' then
    raise exception 'This order is not a cash meetup order.';
  end if;
  if v_order.status not in ('meetup_hold', 'ready_for_pickup') then
    raise exception 'Hold the order for meetup before taking cash.';
  end if;

  if not v_order.stock_deducted then
    for v_item in
      select product_id, size, sum(quantity)::integer as quantity, max(product_title) as title
      from public.order_items
      where order_id = p_order_id
      group by product_id, size
    loop
      select * into v_variant
        from public.product_variants
        where product_id = v_item.product_id and size = v_item.size
        for update;
      if not found then
        raise exception 'Size % of % is missing from stock.', v_item.size, v_item.title;
      end if;
      if v_variant.stock < v_item.quantity then
        raise exception 'Not enough stock for % (size %): only % left.', v_item.title, v_item.size, v_variant.stock;
      end if;
      update public.product_variants
        set stock = stock - v_item.quantity,
            held_qty = case
                         when v_order.hold_active then greatest(held_qty - v_item.quantity, 0)
                         else held_qty
                       end
        where id = v_variant.id;
    end loop;
  end if;

  -- One UPDATE on public.orders: status meetup_hold/ready_for_pickup -> completed (one email).
  update public.orders
    set status = 'completed',
        payment_method = 'Cash',
        paid_at = coalesce(paid_at, now()),
        stock_deducted = true,
        balance_due = 0,
        hold_active = false,
        held_at = null,
        updated_at = now()
    where id = p_order_id
    returning * into v_order;

  return v_order;
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. complete_local_delivery_order — admin
--    Collects the 60% balance for a local delivery order paid (40% deposit)
--    or out for delivery. Records the balance method in balance_payment_method,
--    clears balance_due and sets completed in one UPDATE.
-- ---------------------------------------------------------------------------
create or replace function public.complete_local_delivery_order(p_order_id uuid, p_payment_method text)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_method text := btrim(coalesce(p_payment_method, ''));
begin
  perform public._assert_admin();

  if v_method = '' then
    raise exception 'Choose the payment method for the balance.';
  end if;
  if v_method not in ('Cash App', 'Zelle', 'Apple Cash', 'PayPal', 'Cash', 'Other') then
    raise exception 'Unknown payment method: %', v_method;
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.';
  end if;

  if v_order.status = 'cancelled' then
    raise exception 'This order is cancelled.';
  end if;
  if v_order.status = 'completed' then
    raise exception 'This order is already completed.';
  end if;
  if v_order.fulfillment_type <> 'local_delivery' then
    raise exception 'This order is not a local delivery order.';
  end if;
  if v_order.status not in ('paid', 'ready_for_pickup') or not v_order.stock_deducted then
    raise exception 'Confirm the 40% deposit first.';
  end if;

  update public.orders
    set status = 'completed',
        balance_due = 0,
        balance_payment_method = v_method,
        balance_paid_at = now(),
        paid_at = coalesce(paid_at, now()),
        hold_active = false,
        updated_at = now()
    where id = p_order_id
    returning * into v_order;

  return v_order;
end;
$$;

-- ---------------------------------------------------------------------------
-- 9. cancel_order — admin
--    * refuses shipped, completed and already-cancelled orders (so stock can
--      never be restocked twice)
--    * releases held_qty when the order is on hold
--    * adds stock back ONLY when stock_deducted is true AND p_restock is true
-- ---------------------------------------------------------------------------
create or replace function public.cancel_order(p_order_id uuid, p_restock boolean)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_item record;
  v_variant public.product_variants%rowtype;
  v_restock boolean := coalesce(p_restock, false);
  v_was_hold boolean;
  v_new_stock integer;
  v_new_held integer;
begin
  perform public._assert_admin();

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.';
  end if;

  if v_order.status = 'cancelled' then
    raise exception 'This order is already cancelled.';
  end if;
  if v_order.status in ('shipped', 'completed') then
    raise exception 'A % order cannot be cancelled.', v_order.status;
  end if;

  v_was_hold := v_order.hold_active or v_order.status = 'meetup_hold';

  for v_item in
    select product_id, size, sum(quantity)::integer as quantity
    from public.order_items
    where order_id = p_order_id
    group by product_id, size
  loop
    select * into v_variant
      from public.product_variants
      where product_id = v_item.product_id and size = v_item.size
      for update;
    if not found then
      continue;
    end if;

    v_new_stock := v_variant.stock;
    v_new_held := v_variant.held_qty;

    if v_was_hold then
      v_new_held := greatest(v_variant.held_qty - v_item.quantity, 0);
    end if;
    -- Never add stock back unless it was really deducted and a restock was asked for.
    if v_restock and v_order.stock_deducted then
      v_new_stock := v_variant.stock + v_item.quantity;
    end if;

    if v_new_stock <> v_variant.stock or v_new_held <> v_variant.held_qty then
      update public.product_variants
        set stock = v_new_stock, held_qty = v_new_held
        where id = v_variant.id;
    end if;
  end loop;

  update public.orders
    set status = 'cancelled',
        balance_due = 0,
        hold_active = false,
        held_at = null,
        -- Restocked orders no longer hold stock; un-restocked ones keep stock_deducted = true.
        stock_deducted = case when v_restock and stock_deducted then false else stock_deducted end,
        updated_at = now()
    where id = p_order_id
    returning * into v_order;

  return v_order;
end;
$$;

-- ---------------------------------------------------------------------------
-- 10. Grants
-- ---------------------------------------------------------------------------
grant execute on function public.create_order(text, text, text, jsonb, text, text, text, text, text) to anon, authenticated;
grant execute on function public.lookup_order(text, text) to anon, authenticated;

revoke all on function public.hold_order_for_meetup(uuid) from public, anon, authenticated;
revoke all on function public.confirm_order_payment(uuid, text) from public, anon, authenticated;
revoke all on function public.complete_cash_meetup_order(uuid) from public, anon, authenticated;
revoke all on function public.complete_local_delivery_order(uuid, text) from public, anon, authenticated;
revoke all on function public.cancel_order(uuid, boolean) from public, anon, authenticated;

grant execute on function public.hold_order_for_meetup(uuid) to authenticated;
grant execute on function public.confirm_order_payment(uuid, text) to authenticated;
grant execute on function public.complete_cash_meetup_order(uuid) to authenticated;
grant execute on function public.complete_local_delivery_order(uuid, text) to authenticated;
grant execute on function public.cancel_order(uuid, boolean) to authenticated;

-- Ask PostgREST (Supabase API) to reload its schema cache after the new functions land.
notify pgrst, 'reload schema';

commit;
