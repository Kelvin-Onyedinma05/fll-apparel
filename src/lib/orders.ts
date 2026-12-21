export type FulfillmentType = "shipping" | "local_delivery" | "local_meetup";

/** How a local meetup order is paid. Legacy rows may have null (treated as "online"). */
export type MeetupPaymentMode = "cash" | "online";

export type OrderStatus =
  | "pending_payment"
  | "meetup_hold"
  | "paid"
  | "shipped"
  | "ready_for_pickup"
  | "completed"
  | "cancelled";

export type OrderItemRow = {
  id?: string;
  order_id?: string;
  product_id: string;
  product_title: string;
  image_url: string | null;
  size: string;
  quantity: number;
  unit_price: number | string;
  line_total: number | string;
};

export type OrderRow = {
  id: string;
  order_code: string;
  customer_name: string;
  customer_email: string | null;
  customer_phone: string;
  fulfillment_type: FulfillmentType;
  shipping_address: string | null;
  notes: string | null;
  subtotal: number | string;
  shipping_fee: number | string;
  total: number | string;
  amount_due_now: number | string;
  balance_due: number | string;
  status: OrderStatus;
  payment_method: string | null;
  balance_payment_method?: string | null;
  balance_paid_at?: string | null;
  meetup_payment_mode: MeetupPaymentMode | null;
  held_at: string | null;
  tracking_number: string | null;
  stock_deducted: boolean;
  hold_active: boolean;
  language: "en" | "es";
  created_at: string;
  updated_at: string;
  paid_at: string | null;
  order_items?: OrderItemRow[];
};

/** Return value of create_order(). */
export type CreateOrderResult = {
  order_id: string;
  order_code: string;
  subtotal: number;
  shipping_fee: number;
  total: number;
  amount_due_now: number;
  balance_due: number;
  status: OrderStatus;
  created_at: string;
  items: OrderItemRow[];
};

/** Return value of lookup_order(). */
export type LookupOrderResult = {
  order_code: string;
  status: OrderStatus;
  fulfillment_type: FulfillmentType;
  subtotal: number;
  shipping_fee: number;
  total: number;
  amount_due_now: number;
  balance_due: number;
  tracking_number: string | null;
  created_at: string;
  updated_at: string;
  paid_at: string | null;
  items: OrderItemRow[];
};

export const PAYMENT_METHODS = ["Cash App", "Zelle", "Apple Cash", "PayPal", "Cash", "Other"] as const;

export function toNumber(value: number | string | null | undefined): number {
  const n = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}
