import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getMeetupHoldDeadline } from "../../lib/businessHours";
import { copyText, normalizePhone } from "../../lib/clipboard";
import { formatDateTime, moneyUSD } from "../../lib/format";
import { PAYMENT_METHODS, toNumber, type OrderRow, type OrderStatus } from "../../lib/orders";
import { supabase } from "../../lib/supabase";

type FilterKey = "all" | "pending" | "hold" | "paid" | "completed" | "cancelled";
type Toast = { kind: "ok" | "error"; text: string } | null;
type Db = NonNullable<typeof supabase>;
type BadgeTone = "plain" | "amber" | "blue" | "green" | "cyan" | "dark" | "red";
type HoldInfo = { label: string; past: boolean } | null;
type CardInfo = { main: { text: string; tone: BadgeTone }; sub?: string; hold?: HoldInfo };
type ConfirmState = { kind: "cancel" | "release" | "reverse"; order: OrderRow };

const TRACKING_URL = "https://www.fllapparel.com/tracking";
const MAPS_URL = "https://www.google.com/maps/search/?api=1&query=";

const FILTERS: { key: FilterKey; label: string; statuses: OrderStatus[] | null }[] = [
  { key: "all", label: "All", statuses: null },
  { key: "pending", label: "Pending", statuses: ["pending_payment"] },
  { key: "hold", label: "On Hold", statuses: ["meetup_hold"] },
  { key: "paid", label: "Paid", statuses: ["paid", "shipped", "ready_for_pickup"] },
  { key: "completed", label: "Completed", statuses: ["completed"] },
  { key: "cancelled", label: "Cancelled", statuses: ["cancelled"] },
];

const STATUS_LABEL: Record<OrderStatus, string> = {
  pending_payment: "Pending Payment",
  meetup_hold: "Meetup Hold",
  paid: "Paid",
  shipped: "Shipped",
  ready_for_pickup: "Ready for Pickup",
  completed: "Completed",
  cancelled: "Cancelled",
};

const FULFILLMENT_LABEL: Record<OrderRow["fulfillment_type"], string> = {
  shipping: "US Shipping",
  local_delivery: "Local Delivery",
  local_meetup: "Local Meetup",
};

function isCashMeetup(order: OrderRow): boolean {
  return order.fulfillment_type === "local_meetup" && order.meetup_payment_mode === "cash";
}

/** Hold deadline (display only) for unpaid meetup holds. Never cancels anything. */
function holdInfoFor(order: OrderRow): HoldInfo {
  if (order.fulfillment_type !== "local_meetup" || !order.held_at) return null;
  const cash = isCashMeetup(order);
  // Shown while the order is on hold, and for a cash meetup still unpaid at handoff.
  if (order.status !== "meetup_hold" && !(cash && order.status === "ready_for_pickup")) return null;
  const deadline = getMeetupHoldDeadline(order.held_at);
  if (!deadline.label) return null;
  return { label: deadline.label, past: deadline.isPastDeadline };
}

/** Badge text + tone for each order type and status. */
function describeOrder(order: OrderRow): CardInfo {
  const total = moneyUSD(toNumber(order.total));
  const balance = toNumber(order.balance_due);
  const cash = isCashMeetup(order);
  const hold = holdInfoFor(order) ?? undefined;
  const holdTone: BadgeTone = hold?.past ? "amber" : "plain";

  if (order.status === "cancelled") return { main: { text: "Cancelled", tone: "red" } };
  if (order.status === "completed") {
    if (order.fulfillment_type === "shipping") return { main: { text: "Completed", tone: "dark" } };
    if (cash) return { main: { text: "Completed — Cash Paid", tone: "dark" } };
    return { main: { text: "Completed — Paid in Full", tone: "dark" } };
  }
  if (order.status === "shipped") {
    return {
      main: { text: "Shipped", tone: "cyan" },
      sub: order.tracking_number ? `Tracking ${order.tracking_number}` : undefined,
    };
  }
  if (order.status === "pending_payment") {
    if (order.fulfillment_type === "shipping") {
      return { main: { text: `Awaiting Full Payment (${total})`, tone: "amber" } };
    }
    if (order.fulfillment_type === "local_delivery") {
      return { main: { text: "Awaiting Distance Check & 40% Deposit", tone: "amber" } };
    }
    if (cash) return { main: { text: "CASH AT MEETUP — Unreserved", tone: "amber" } };
    return { main: { text: "PAYING ONLINE — Unpaid", tone: "amber" } };
  }
  if (order.status === "meetup_hold") {
    if (cash) return { main: { text: `On Hold — Awaiting Cash (${total})`, tone: holdTone }, hold };
    return { main: { text: "On Hold — Awaiting Payment", tone: hold?.past ? "amber" : "blue" }, hold };
  }
  if (order.status === "ready_for_pickup") {
    if (cash) return { main: { text: `Ready for Meetup — Cash Due (${total})`, tone: holdTone }, hold };
    if (order.fulfillment_type === "local_delivery") {
      if (balance > 0) {
        return { main: { text: `40% Deposit Paid — ${moneyUSD(balance)} Due at Drop-Off`, tone: "amber" } };
      }
      return { main: { text: "Out for Delivery — Paid in Full", tone: "green" } };
    }
    return { main: { text: "Paid — Ready for Meetup", tone: "green" } };
  }
  if (order.status === "paid") {
    if (order.fulfillment_type === "shipping") return { main: { text: "Paid — Ready to Ship", tone: "green" } };
    if (order.fulfillment_type === "local_delivery") {
      if (balance > 0) {
        return { main: { text: `40% Deposit Paid — ${moneyUSD(balance)} Due at Drop-Off`, tone: "amber" } };
      }
      return { main: { text: "Paid in Full", tone: "green" } };
    }
    if (cash) return { main: { text: `On Hold — Awaiting Cash (${total})`, tone: "plain" } };
    return { main: { text: "Paid — Ready for Meetup", tone: "green" } };
  }
  return { main: { text: STATUS_LABEL[order.status] ?? order.status, tone: "plain" } };
}

/** Short status phrase for the pre-filled buyer text message. */
function statusPhrase(order: OrderRow): string {
  switch (order.status) {
    case "pending_payment":
      return "pending payment";
    case "meetup_hold":
      return isCashMeetup(order) ? "on hold for meetup, cash due at meetup" : "on hold for meetup";
    case "paid":
      if (order.fulfillment_type === "shipping") return "paid and getting ready to ship";
      if (order.fulfillment_type === "local_delivery") return "deposit paid, balance due at drop-off";
      return "paid and ready for meetup";
    case "ready_for_pickup":
      if (order.fulfillment_type === "local_delivery") return "out for delivery";
      return isCashMeetup(order) ? "ready for meetup, cash due at meetup" : "ready for meetup";
    case "shipped":
      return "shipped";
    case "completed":
      return "completed";
    case "cancelled":
      return "cancelled";
    default:
      return order.status;
  }
}

/** sms: link with the buyer name, Order ID, status and tracking link. The phone never goes in the URL. */
function smsHref(order: OrderRow): string {
  const firstName = (order.customer_name ?? "").trim().split(/\s+/)[0] || "there";
  const link = `${TRACKING_URL}?code=${encodeURIComponent(order.order_code)}`;
  const body = `Hi ${firstName}, this is FLL Apparel. Order ${order.order_code} is ${statusPhrase(order)}. Track it here: ${link}`;
  return `sms:${normalizePhone(order.customer_phone)}?&body=${encodeURIComponent(body)}`;
}

function AddressBlock({
  label,
  value,
  maps,
}: {
  label: string;
  value: string | null;
  maps?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  const text = (value ?? "").trim();
  if (!text) return null;

  return (
    <div className="adm-address">
      <span className="adm-address-label">{label}</span>
      <p className="adm-address-text">{text}</p>
      <div className="adm-action-group">
        <button
          type="button"
          className="adm-btn sm"
          onClick={async () => {
            await copyText(text);
            setCopied(true);
            if (timer.current !== null) window.clearTimeout(timer.current);
            timer.current = window.setTimeout(() => setCopied(false), 1600);
          }}
        >
          {copied ? "Copied!" : "Copy address"}
        </button>
        {maps && (
          <a
            className="adm-btn sm"
            href={`${MAPS_URL}${encodeURIComponent(text)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Check Address (Maps)
          </a>
        )}
      </div>
    </div>
  );
}

export function AdminOrders() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [payMethod, setPayMethod] = useState<Record<string, string>>({});
  const [trackingDraft, setTrackingDraft] = useState<Record<string, string>>({});
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [toast, setToast] = useState<Toast>(null);
  const toastTimer = useRef<number | null>(null);
  const requestId = useRef(0);

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (!confirmState) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setConfirmState(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmState]);

  const showToast = useCallback((next: NonNullable<Toast>) => {
    setToast(next);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  const load = useCallback(async (silent = false) => {
    const db = supabase;
    if (!db) return;
    const id = ++requestId.current;
    if (!silent) setLoading(true);
    const { data, error } = await db
      .from("orders")
      .select("*, order_items(*)")
      .order("created_at", { ascending: false })
      .limit(300);
    if (id !== requestId.current) return;
    if (error) {
      setLoadError(error.message);
      setLoading(false);
      return;
    }
    setLoadError(null);
    setOrders((data ?? []) as OrderRow[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /** Runs an RPC or admin update, shows the result, then refreshes the list. */
  const run = async (
    order: OrderRow,
    key: string,
    okText: string,
    fn: (db: Db) => PromiseLike<{ error: { message: string } | null }>,
  ) => {
    const db = supabase;
    if (!db || busy) return;
    setBusy(`${order.id}:${key}`);
    try {
      const { error } = await fn(db);
      if (error) {
        showToast({ kind: "error", text: `${order.order_code}: ${error.message}` });
      } else {
        showToast({ kind: "ok", text: `${order.order_code}: ${okText}` });
      }
    } catch (err) {
      showToast({
        kind: "error",
        text: `${order.order_code}: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
    setBusy(null);
    await load(true);
  };

  const methodFor = (order: OrderRow) => payMethod[order.id] ?? PAYMENT_METHODS[0];

  /** Payment method picker — the same options for every confirm / collect action. */
  const picker = (order: OrderRow) => (
    <select
      className="adm-select"
      value={methodFor(order)}
      onChange={(event) => setPayMethod((prev) => ({ ...prev, [order.id]: event.target.value }))}
      aria-label={`Payment method for ${order.order_code}`}
    >
      {PAYMENT_METHODS.map((method) => (
        <option key={method} value={method}>
          {method}
        </option>
      ))}
    </select>
  );

  const confirmPayment = (order: OrderRow) => {
    const method = methodFor(order);
    void run(order, "confirm", `payment confirmed (${method})`, (db) =>
      db.rpc("confirm_order_payment", { p_order_id: order.id, p_payment_method: method }),
    );
  };

  const holdForMeetup = (order: OrderRow) => {
    void run(order, "hold", "held for meetup", (db) =>
      db.rpc("hold_order_for_meetup", { p_order_id: order.id }),
    );
  };

  const completeCash = (order: OrderRow) => {
    void run(order, "complete", "cash received and order completed", (db) =>
      db.rpc("complete_cash_meetup_order", { p_order_id: order.id }),
    );
  };

  const completeDelivery = (order: OrderRow) => {
    const balance = toNumber(order.balance_due);
    if (balance <= 0) {
      updateStatus(order, "completed");
      return;
    }
    const method = methodFor(order);
    void run(order, "complete", `balance collected (${method}) and order completed`, (db) =>
      db.rpc("complete_local_delivery_order", { p_order_id: order.id, p_payment_method: method }),
    );
  };

  const updateStatus = (order: OrderRow, status: OrderStatus) => {
    void run(order, `status-${status}`, `marked ${STATUS_LABEL[status].toLowerCase()}`, (db) =>
      db.from("orders").update({ status, updated_at: new Date().toISOString() }).eq("id", order.id),
    );
  };

  const saveTracking = (order: OrderRow) => {
    const value = (trackingDraft[order.id] ?? order.tracking_number ?? "").trim();
    void run(order, "tracking", value ? "tracking number saved" : "tracking number cleared", (db) =>
      db
        .from("orders")
        .update({ tracking_number: value || null, updated_at: new Date().toISOString() })
        .eq("id", order.id),
    );
  };

  const saveTrackingAndShip = (order: OrderRow) => {
    const value = (trackingDraft[order.id] ?? order.tracking_number ?? "").trim();
    if (!value) {
      showToast({ kind: "error", text: `${order.order_code}: add a tracking number first.` });
      return;
    }
    void run(order, "ship", "tracking saved and marked shipped", (db) =>
      db
        .from("orders")
        .update({ tracking_number: value, status: "shipped", updated_at: new Date().toISOString() })
        .eq("id", order.id),
    );
  };

  const runConfirm = (state: ConfirmState, order: OrderRow) => {
    setConfirmState(null);
    if (state.kind === "reverse") {
      void run(order, "cancel-restock", "reversed and restocked", (db) =>
        db.rpc("cancel_order", { p_order_id: order.id, p_restock: true }),
      );
      return;
    }
    if (state.kind === "release") {
      void run(order, "release", "hold released and order cancelled", (db) =>
        db.rpc("cancel_order", { p_order_id: order.id, p_restock: false }),
      );
      return;
    }
    void run(order, "cancel", "cancelled", (db) =>
      db.rpc("cancel_order", { p_order_id: order.id, p_restock: false }),
    );
  };

  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of FILTERS) {
      map[item.key] = item.statuses
        ? orders.filter((order) => item.statuses!.includes(order.status)).length
        : orders.length;
    }
    return map;
  }, [orders]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    const activeFilter = FILTERS.find((item) => item.key === filter);
    return orders.filter((order) => {
      if (activeFilter?.statuses && !activeFilter.statuses.includes(order.status)) return false;
      if (!q) return true;
      const phone = order.customer_phone ?? "";
      const phoneDigits = normalizePhone(phone).replace(/\D/g, "");
      return (
        order.order_code.toLowerCase().includes(q) ||
        (order.customer_name ?? "").toLowerCase().includes(q) ||
        phone.toLowerCase().includes(q) ||
        (digits.length >= 3 && phoneDigits.includes(digits))
      );
    });
  }, [orders, filter, query]);

  const isBusy = (order: OrderRow, key?: string) =>
    key ? busy === `${order.id}:${key}` : Boolean(busy && busy.startsWith(`${order.id}:`));

  const trackingInput = (order: OrderRow, label = "Tracking number") => (
    <div className="adm-tracking-row">
      <input
        className="adm-input mono"
        value={trackingDraft[order.id] ?? order.tracking_number ?? ""}
        onChange={(event) => setTrackingDraft((prev) => ({ ...prev, [order.id]: event.target.value }))}
        placeholder="USPS / carrier tracking number"
        aria-label={`${label} for ${order.order_code}`}
      />
      <button
        type="button"
        className="adm-btn"
        disabled={isBusy(order)}
        onClick={() => saveTracking(order)}
      >
        {isBusy(order, "tracking") ? "Saving…" : "Save"}
      </button>
    </div>
  );

  /** Subtle "More" menu: only for orders that are already paid (manual refund + restock). */
  const moreMenu = (order: OrderRow) => (
    <details className="adm-more">
      <summary>More</summary>
      <div className="adm-more-body">
        <button
          type="button"
          className="adm-more-danger"
          disabled={isBusy(order)}
          onClick={(event) => {
            event.currentTarget.closest("details")?.removeAttribute("open");
            setConfirmState({ kind: "reverse", order });
          }}
        >
          Reverse &amp; Restock (manual refund required)
        </button>
      </div>
    </details>
  );

  /** Copyable address shown once per card (shipping + local delivery). */
  const addressBlock = (order: OrderRow): ReactNode => {
    if (order.status === "cancelled") return null;
    if (order.fulfillment_type === "shipping") {
      return <AddressBlock label="Ship to" value={order.shipping_address} />;
    }
    if (order.fulfillment_type === "local_delivery") {
      return <AddressBlock label="Deliver to" value={order.shipping_address} maps />;
    }
    return null;
  };

  const actionButtons = (order: OrderRow): ReactNode => {
    const b = (key: string) => isBusy(order, key);
    const off = isBusy(order);
    const status = order.status;
    const ft = order.fulfillment_type;
    const cash = isCashMeetup(order);
    const balance = toNumber(order.balance_due);

    if (status === "cancelled") {
      return (
        <p className="adm-order-closed">
          Order cancelled. {order.stock_deducted ? "Stock was not returned." : "No stock is held by this order."}
        </p>
      );
    }

    if (status === "completed") {
      return <p className="adm-order-closed">Completed — nothing left to do.</p>;
    }

    /* ---------------- US Shipping ---------------- */
    if (ft === "shipping") {
      if (status === "pending_payment") {
        return (
          <div className="adm-actions">
            <div className="adm-action-group">
              {picker(order)}
              <button type="button" className="adm-primary sm" disabled={off} onClick={() => confirmPayment(order)}>
                {b("confirm") ? "Confirming…" : "Confirm Payment"}
              </button>
            </div>
            <div className="adm-action-group">
              <button
                type="button"
                className="adm-danger ghost"
                disabled={off}
                onClick={() => setConfirmState({ kind: "cancel", order })}
              >
                {b("cancel") ? "Cancelling…" : "Cancel Order"}
              </button>
            </div>
          </div>
        );
      }
      if (status === "paid") {
        return (
          <div className="adm-actions">
            {trackingInput(order)}
            <div className="adm-action-group">
              <button type="button" className="adm-primary sm" disabled={off} onClick={() => saveTrackingAndShip(order)}>
                {b("ship") ? "Saving…" : "Save Tracking & Mark Shipped"}
              </button>
            </div>
            {moreMenu(order)}
          </div>
        );
      }
      if (status === "shipped") {
        return (
          <div className="adm-actions">
            {trackingInput(order, "Update tracking number")}
            <div className="adm-action-group">
              <button
                type="button"
                className="adm-primary sm"
                disabled={off}
                onClick={() => updateStatus(order, "completed")}
              >
                {b("status-completed") ? "Saving…" : "Mark Completed"}
              </button>
            </div>
          </div>
        );
      }
    }

    /* ---------------- Local Delivery (40% deposit / 60% balance) ---------------- */
    if (ft === "local_delivery") {
      if (status === "pending_payment") {
        return (
          <div className="adm-actions">
            <div className="adm-action-group">
              {picker(order)}
              <button type="button" className="adm-primary sm" disabled={off} onClick={() => confirmPayment(order)}>
                {b("confirm") ? "Confirming…" : "Confirm 40% Deposit"}
              </button>
            </div>
            <div className="adm-action-group">
              <button
                type="button"
                className="adm-danger ghost"
                disabled={off}
                onClick={() => setConfirmState({ kind: "cancel", order })}
              >
                {b("cancel") ? "Cancelling…" : "Cancel Order"}
              </button>
            </div>
          </div>
        );
      }
      if (status === "paid" || status === "ready_for_pickup") {
        return (
          <div className="adm-actions">
            <div className="adm-action-group">
              {picker(order)}
              <button type="button" className="adm-primary sm" disabled={off} onClick={() => completeDelivery(order)}>
                {b("complete")
                  ? "Saving…"
                  : balance > 0
                    ? `${moneyUSD(balance)} Balance Collected & Complete`
                    : "Mark Completed"}
              </button>
            </div>
            <div className="adm-action-group">
              {status === "paid" && (
                <button
                  type="button"
                  className="adm-btn"
                  disabled={off}
                  onClick={() => updateStatus(order, "ready_for_pickup")}
                >
                  {b("status-ready_for_pickup") ? "Saving…" : "Mark Out for Delivery"}
                </button>
              )}
            </div>
            {moreMenu(order)}
          </div>
        );
      }
    }

    /* ---------------- Local Meetup ---------------- */
    if (ft === "local_meetup") {
      if (cash) {
        if (status === "pending_payment") {
          return (
            <div className="adm-actions">
              <div className="adm-action-group">
                <button type="button" className="adm-primary sm" disabled={off} onClick={() => holdForMeetup(order)}>
                  {b("hold") ? "Holding…" : "Hold Item for Meetup"}
                </button>
              </div>
              <div className="adm-action-group">
                <button
                  type="button"
                  className="adm-danger ghost"
                  disabled={off}
                  onClick={() => setConfirmState({ kind: "cancel", order })}
                >
                  {b("cancel") ? "Cancelling…" : "Cancel Order"}
                </button>
              </div>
            </div>
          );
        }
        if (status === "meetup_hold" || status === "ready_for_pickup") {
          return (
            <div className="adm-actions">
              <div className="adm-action-group">
                <button type="button" className="adm-primary sm" disabled={off} onClick={() => completeCash(order)}>
                  {b("complete") ? "Saving…" : "Cash Received & Complete"}
                </button>
              </div>
              <div className="adm-action-group">
                {status === "meetup_hold" && (
                  <button
                    type="button"
                    className="adm-btn"
                    disabled={off}
                    onClick={() => updateStatus(order, "ready_for_pickup")}
                  >
                    {b("status-ready_for_pickup") ? "Saving…" : "Mark Ready for Meetup"}
                  </button>
                )}
                <button
                  type="button"
                  className="adm-danger ghost"
                  disabled={off}
                  onClick={() => setConfirmState({ kind: "release", order })}
                >
                  {b("release") ? "Releasing…" : "Release Hold & Cancel"}
                </button>
              </div>
            </div>
          );
        }
      } else {
        if (status === "pending_payment") {
          return (
            <div className="adm-actions">
              <div className="adm-action-group">
                {picker(order)}
                <button type="button" className="adm-primary sm" disabled={off} onClick={() => confirmPayment(order)}>
                  {b("confirm") ? "Confirming…" : "Confirm Payment"}
                </button>
              </div>
              <div className="adm-action-group">
                <button type="button" className="adm-btn" disabled={off} onClick={() => holdForMeetup(order)}>
                  {b("hold") ? "Holding…" : "Hold Item"}
                </button>
                <button
                  type="button"
                  className="adm-danger ghost"
                  disabled={off}
                  onClick={() => setConfirmState({ kind: "cancel", order })}
                >
                  {b("cancel") ? "Cancelling…" : "Cancel Order"}
                </button>
              </div>
            </div>
          );
        }
        if (status === "meetup_hold") {
          return (
            <div className="adm-actions">
              <div className="adm-action-group">
                {picker(order)}
                <button type="button" className="adm-primary sm" disabled={off} onClick={() => confirmPayment(order)}>
                  {b("confirm") ? "Confirming…" : "Confirm Payment"}
                </button>
              </div>
              <div className="adm-action-group">
                <button
                  type="button"
                  className="adm-danger ghost"
                  disabled={off}
                  onClick={() => setConfirmState({ kind: "release", order })}
                >
                  {b("release") ? "Releasing…" : "Release Hold & Cancel"}
                </button>
              </div>
            </div>
          );
        }
        if (status === "paid" || status === "ready_for_pickup") {
          return (
            <div className="adm-actions">
              <div className="adm-action-group">
                <button
                  type="button"
                  className="adm-primary sm"
                  disabled={off}
                  onClick={() => updateStatus(order, "completed")}
                >
                  {b("status-completed") ? "Saving…" : "Mark Completed"}
                </button>
              </div>
              <div className="adm-action-group">
                {status === "paid" && (
                  <button
                    type="button"
                    className="adm-btn"
                    disabled={off}
                    onClick={() => updateStatus(order, "ready_for_pickup")}
                  >
                    {b("status-ready_for_pickup") ? "Saving…" : "Mark Ready for Meetup"}
                  </button>
                )}
              </div>
              {moreMenu(order)}
            </div>
          );
        }
      }
    }

    // Any other paid-like row (for example an unusual legacy state): allow completing, never cancelling.
    if (status === "paid" || status === "shipped" || status === "ready_for_pickup") {
      return (
        <div className="adm-actions">
          <div className="adm-action-group">
            <button
              type="button"
              className="adm-primary sm"
              disabled={off}
              onClick={() => updateStatus(order, "completed")}
            >
              {b("status-completed") ? "Saving…" : "Mark Completed"}
            </button>
          </div>
        </div>
      );
    }

    return trackingInput(order);
  };

  const dialog = confirmState
    ? (() => {
        const { kind, order } = confirmState;
        const title =
          kind === "cancel"
            ? `Cancel order ${order.order_code}?`
            : kind === "release"
              ? `Release hold on ${order.order_code}?`
              : `Reverse & restock ${order.order_code}?`;
        const lines =
          kind === "reverse"
            ? ["1. Refund the customer manually first.", "2. This puts the item(s) back in stock."]
            : kind === "release"
              ? ["The hold is released and the order is cancelled. The units go back to the store."]
              : [
                  "This cancels the order. No payment is taken or refunded here.",
                  order.hold_active ? "The units go back to the store." : "No stock is held by this order.",
                ];
        const confirmLabel =
          kind === "cancel" ? "Cancel Order" : kind === "release" ? "Release Hold & Cancel" : "Reverse & Restock";
        return (
          <div
            className="adm-modal-backdrop"
            role="presentation"
            onClick={(event) => {
              if (event.target === event.currentTarget) setConfirmState(null);
            }}
          >
            <div className="adm-dialog" role="dialog" aria-modal="true" aria-labelledby="adm-dialog-title">
              <h2 id="adm-dialog-title" className="adm-dialog-title">
                {title}
              </h2>
              {lines.map((line) => (
                <p className="adm-dialog-line" key={line}>
                  {line}
                </p>
              ))}
              <div className="adm-dialog-actions">
                <button type="button" className="adm-btn" onClick={() => setConfirmState(null)}>
                  Keep order
                </button>
                <button type="button" className="adm-danger" onClick={() => runConfirm(confirmState, order)}>
                  {confirmLabel}
                </button>
              </div>
            </div>
          </div>
        );
      })()
    : null;

  return (
    <section className="adm-page">
      <div className="adm-page-head">
        <div>
          <span className="eyebrow">Orders</span>
          <h1 className="adm-title">Orders</h1>
        </div>
        <button type="button" className="adm-btn" onClick={() => void load()} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      <div className="adm-search-row">
        <input
          type="search"
          className="adm-input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search Order ID, name, or phone"
          aria-label="Search orders"
        />
      </div>

      <div className="adm-pills" role="group" aria-label="Filter orders">
        {FILTERS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`adm-pill${filter === item.key ? " active" : ""}`}
            aria-pressed={filter === item.key}
            onClick={() => setFilter(item.key)}
          >
            {item.label}
            <span className="adm-pill-count">{counts[item.key] ?? 0}</span>
          </button>
        ))}
      </div>

      {loading && orders.length === 0 && (
        <div className="adm-empty" aria-busy="true">
          Loading orders…
        </div>
      )}

      {loadError && (
        <div className="adm-empty error" role="alert">
          <p>Could not load orders: {loadError}</p>
          <button type="button" className="adm-btn" onClick={() => void load()}>
            Try again
          </button>
        </div>
      )}

      {!loading && !loadError && visible.length === 0 && (
        <div className="adm-empty">{orders.length === 0 ? "No orders yet." : "No orders match this filter."}</div>
      )}

      <div className="adm-orders">
        {visible.map((order) => {
          const items = order.order_items ?? [];
          const balance = toNumber(order.balance_due);
          const info = describeOrder(order);
          const cash = isCashMeetup(order);
          return (
            <article className="adm-order" key={order.id}>
              <header className="adm-order-head">
                <div>
                  <div className="adm-order-code mono">{order.order_code}</div>
                  <div className="adm-order-time">{formatDateTime(order.created_at)}</div>
                </div>
                <div className="adm-head-badges">
                  <span className={`adm-badge tone-${info.main.tone}`}>{info.main.text}</span>
                  {info.hold &&
                    (info.hold.past ? (
                      <span className="adm-hold-chip past">Past 2h business hold</span>
                    ) : (
                      <span className="adm-hold-chip">Hold until {info.hold.label}</span>
                    ))}
                  {info.sub && <span className="adm-head-sub mono">{info.sub}</span>}
                </div>
              </header>

              <div className="adm-order-customer">
                <div className="adm-order-name">{order.customer_name}</div>
                <div className="adm-contact-row">
                  <a className="adm-chip" href={`tel:${normalizePhone(order.customer_phone)}`}>
                    {order.customer_phone}
                  </a>
                  <a className="adm-text-buyer" href={smsHref(order)}>
                    Text Buyer
                  </a>
                  {order.customer_email && (
                    <a className="adm-chip" href={`mailto:${order.customer_email}`}>
                      {order.customer_email}
                    </a>
                  )}
                </div>
              </div>

              <dl className="adm-order-meta">
                <div>
                  <dt>Fulfillment</dt>
                  <dd>
                    {FULFILLMENT_LABEL[order.fulfillment_type] ?? order.fulfillment_type}
                    {order.fulfillment_type === "local_meetup" &&
                      (cash ? " · Cash at Meetup" : " · Pay Online")}
                  </dd>
                </div>
                {order.payment_method && (
                  <div>
                    <dt>Payment</dt>
                    <dd>{order.payment_method}</dd>
                  </div>
                )}
                {order.balance_payment_method && (
                  <div>
                    <dt>Balance paid with</dt>
                    <dd>{order.balance_payment_method}</dd>
                  </div>
                )}
                <div>
                  <dt>Language</dt>
                  <dd>{order.language.toUpperCase()}</dd>
                </div>
                {order.fulfillment_type === "local_meetup" && order.shipping_address && (
                  <div className="wide">
                    <dt>Meetup</dt>
                    <dd>{order.shipping_address}</dd>
                  </div>
                )}
                {order.notes && (
                  <div className="wide">
                    <dt>Notes</dt>
                    <dd>{order.notes}</dd>
                  </div>
                )}
              </dl>

              <div className="adm-items">
                {items.map((item, index) => (
                  <div className="adm-item" key={item.id ?? `${item.product_id}-${item.size}-${index}`}>
                    {item.image_url && <img src={item.image_url} alt="" loading="lazy" />}
                    <div className="adm-item-copy">
                      <span className="adm-item-name">{item.product_title}</span>
                      <span className="adm-item-meta">
                        Size {item.size} × {item.quantity}
                      </span>
                    </div>
                    <span className="adm-item-price mono">
                      {moneyUSD(toNumber(item.line_total ?? toNumber(item.unit_price) * item.quantity))}
                    </span>
                  </div>
                ))}
              </div>

              <div className="adm-totals">
                <div>
                  <span>Total</span>
                  <b className="mono">{moneyUSD(toNumber(order.total))}</b>
                </div>
                <div>
                  <span>Due Now</span>
                  <b className="mono">{moneyUSD(toNumber(order.amount_due_now))}</b>
                </div>
                <div className={balance > 0 ? "balance" : ""}>
                  <span>Balance Due</span>
                  <b className="mono">{moneyUSD(balance)}</b>
                </div>
                <div className="sub">
                  <span>
                    Subtotal {moneyUSD(toNumber(order.subtotal))} · Shipping{" "}
                    {toNumber(order.shipping_fee) > 0 ? moneyUSD(toNumber(order.shipping_fee)) : "$0.00"}
                  </span>
                </div>
              </div>

              {addressBlock(order)}
              {actionButtons(order)}
            </article>
          );
        })}
      </div>

      {dialog}

      {toast && (
        <div className={`adm-toast ${toast.kind}`} role="status" aria-live="polite">
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}
    </section>
  );
}
