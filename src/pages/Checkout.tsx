import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { PAYMENT, STORE_CONFIG, type Product } from "../data";
import { computeDue, useStore, type OrderContact, type OrderFulfillment } from "../store";
import { copyText } from "../lib/clipboard";
import { formatDateTime } from "../lib/format";
import { supabase } from "../lib/supabase";
import type { CreateOrderResult, MeetupPaymentMode, OrderItemRow } from "../lib/orders";

type Method = OrderFulfillment;

type Receipt = {
  id: string;
  code: string;
  date: string;
  lines: { productId: string; name: string; size: string; qty: number; price: number; image?: string }[];
  subtotal: number;
  shippingFee: number;
  total: number;
  dueNow: number;
  balanceDue: number;
  order: OrderContact;
};

/** Maps the create_order() RPC result. Server totals are the source of truth. */
function toReceipt(
  result: CreateOrderResult,
  order: OrderContact,
  findProduct: (id: string) => Product | undefined,
): Receipt {
  const lines = (result.items ?? []).map((item: OrderItemRow) => {
    // The RPC returns the saved items. If a display field is missing, use the live catalog.
    const local = findProduct(item.product_id);
    return {
      productId: item.product_id,
      name: item.product_title || local?.name || item.product_id,
      size: item.size,
      qty: Number(item.quantity) || 0,
      price: Number(item.unit_price ?? local?.price) || 0,
      image: item.image_url ?? local?.image,
    };
  });
  return {
    id: result.order_id,
    code: result.order_code,
    date: result.created_at ?? new Date().toISOString(),
    lines,
    subtotal: Number(result.subtotal) || 0,
    shippingFee: Number(result.shipping_fee) || 0,
    total: Number(result.total) || 0,
    dueNow: Number(result.amount_due_now) || 0,
    balanceDue: Number(result.balance_due) || 0,
    order,
  };
}

type FormState = {
  name: string;
  phone: string;
  email: string;
  notes: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  meetupArea: string;
  meetupTime: string;
};

const EMPTY_FORM: FormState = {
  name: "",
  phone: "",
  email: "",
  notes: "",
  address: "",
  city: "",
  state: "",
  zip: "",
  meetupArea: "",
  meetupTime: "",
};

const STATES = ["AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY","DC"];

const WEB3FORMS_URL = "https://api.web3forms.com/submit";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function CopyButton({
  value,
  label,
  copiedLabel,
  className,
}: {
  value: string;
  label: string;
  copiedLabel: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  return (
    <button
      type="button"
      className={`copy-btn${copied ? " copied" : ""}${className ? ` ${className}` : ""}`}
      onClick={async () => {
        await copyText(value);
        setCopied(true);
        if (timer.current !== null) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setCopied(false), 1800);
      }}
    >
      {copied ? copiedLabel : label}
    </button>
  );
}

function CopyDetail({
  label,
  value,
  display,
  copyLabel,
  copiedLabel,
  ariaLabel,
  wide,
}: {
  label: string;
  value: string;
  display?: string;
  copyLabel: string;
  copiedLabel: string;
  ariaLabel: string;
  wide?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  return (
    <button
      type="button"
      className={`pay-copy-item${wide ? " wide" : ""}${copied ? " copied" : ""}`}
      aria-label={ariaLabel}
      onClick={async () => {
        await copyText(value);
        setCopied(true);
        if (timer.current !== null) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setCopied(false), 1600);
      }}
    >
      <span className="pay-copy-top">
        <span className="pay-copy-label">{label}</span>
        <span className="pay-copy-state" aria-live="polite">
          {copied ? copiedLabel : copyLabel}
        </span>
      </span>
      <span className="pay-copy-value mono">{display ?? value}</span>
    </button>
  );
}

const PAY_ICONS: Record<"cashapp" | "zelle" | "apple" | "paypal", ReactNode> = {
  cashapp: (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 4.2v15.6" stroke="#fff" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path
        d="M16.4 8.1c-.7-1.5-2.4-2.4-4.4-2.4-2.4 0-4.2 1.4-4.2 3.4 0 1.9 1.6 2.7 4.2 3.3 2.6.6 4.2 1.4 4.2 3.4 0 2-1.8 3.4-4.3 3.4-2 0-3.8-.9-4.5-2.5"
        stroke="#fff"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  ),
  zelle: (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M7 6.8h10L7 17.2h10"
        stroke="#fff"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  ),
  apple: (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M6.2 8.6c1.4 1 2.1 2.2 2.1 3.4s-.7 2.4-2.1 3.4" stroke="#fff" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M10.4 5.6c2.3 1.7 3.5 3.8 3.5 6.4s-1.2 4.7-3.5 6.4" stroke="#fff" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M14.7 3.2c3.3 2.5 5 5.4 5 8.8s-1.7 6.3-5 8.8" stroke="#fff" strokeWidth="2" strokeLinecap="round" fill="none" />
    </svg>
  ),
  paypal: (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M7.4 19.8 9.7 4.2h5.1c2.7 0 4.1 1.5 3.7 3.9-.5 2.8-2.4 4.3-5.3 4.3h-2.2l-.9 7.4H7.4z" fill="#fff" />
      <path d="M10.6 19.8h2.5l.7-5.1h1.7c2.1 0 3.8-1.2 4.3-3.3-.1.6-.2 1.1-.3 1.6-.5 2.5-2.3 3.8-4.7 3.8h-1.9l-.6 3z" fill="rgba(255,255,255,.72)" />
    </svg>
  ),
};

export function Checkout() {
  const { bag, stock, removeLine, clearBag, reload, money, lang, t, productById } = useStore();

  const [method, setMethod] = useState<Method>("shipping");
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [meetupPay, setMeetupPay] = useState<MeetupPaymentMode | "">("");
  const mountedRef = useRef(true);
  const noticeTimer = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    };
  }, []);

  const notify = (text: string) => {
    setNotice(text);
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2600);
  };

  const copyWithNotice = async (value: string, text: string) => {
    await copyText(value);
    notify(text);
  };

  type LineEntry = { line: (typeof bag)[number]; product: NonNullable<ReturnType<typeof productById>> };
  const lines = useMemo<LineEntry[]>(
    () =>
      bag
        .map((line) => ({ line, product: productById(line.productId) }))
        .filter((entry): entry is LineEntry => Boolean(entry.product)),
    [bag, productById],
  );

  const subtotal = lines.reduce((sum, entry) => sum + entry.product.price * entry.line.qty, 0);
  const shippingFee = method === "shipping" ? STORE_CONFIG.shippingFee : 0;
  const { total, dueNow, balanceDue } = computeDue(method, subtotal, shippingFee);

  const setField = (key: keyof FormState, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: false }));
    if (formError) setFormError(null);
  };

  const chooseMethod = (next: Method) => {
    setMethod(next);
    setErrors({});
    setFormError(null);
  };

  const chooseMeetupPay = (next: MeetupPaymentMode) => {
    setMeetupPay(next);
    if (errors.meetupPay) setErrors((prev) => ({ ...prev, meetupPay: false }));
    if (formError) setFormError(null);
  };

  const validate = () => {
    const next: Record<string, boolean> = {};
    if (!form.name.trim()) next.name = true;
    if (!form.phone.trim()) next.phone = true;
    const email = form.email.trim();
    if (!email || !EMAIL_RE.test(email)) next.email = true;
    if (method === "shipping" || method === "delivery") {
      if (!form.address.trim()) next.address = true;
      if (!form.city.trim()) next.city = true;
      if (!form.state) next.state = true;
      if (!form.zip.trim()) next.zip = true;
    }
    if (method === "meetup") {
      if (!meetupPay) next.meetupPay = true;
      if (!form.meetupArea.trim()) next.meetupArea = true;
      if (!form.meetupTime.trim()) next.meetupTime = true;
    }
    setErrors(next);
    if (Object.keys(next).length > 0) {
      setFormError(next.email && Object.keys(next).length === 1 ? t("checkout.emailInvalid") : t("checkout.required"));
      return false;
    }
    return true;
  };

  const fullAddress = [form.address.trim(), form.city.trim(), [form.state, form.zip.trim()].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ");

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    if (lines.length === 0) return;
    setFormError(null);
    if (!validate()) return;

    if (!supabase) {
      setFormError(t("store.configBody"));
      return;
    }

    // Quick client check before the call. The server does the real stock check.
    const insufficient = lines.some(
      (entry) => (stock[entry.product.id]?.[entry.line.size] ?? 0) < entry.line.qty,
    );
    if (insufficient) {
      setFormError(t("checkout.stockError"));
      return;
    }

    const order: OrderContact = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      fulfillment: method,
      address: method === "shipping" || method === "delivery" ? form.address.trim() : undefined,
      city: method === "shipping" || method === "delivery" ? form.city.trim() : undefined,
      state: method === "shipping" || method === "delivery" ? form.state : undefined,
      zip: method === "shipping" || method === "delivery" ? form.zip.trim() : undefined,
      meetupArea: method === "meetup" ? form.meetupArea.trim() : undefined,
      meetupTime: method === "meetup" ? form.meetupTime.trim() : undefined,
      meetupPaymentMode: method === "meetup" && meetupPay ? meetupPay : undefined,
      notes: form.notes.trim() || undefined,
    };

    const rpcFulfillment =
      method === "shipping" ? "shipping" : method === "delivery" ? "local_delivery" : "local_meetup";
    const fulfillmentLabel =
      method === "shipping" ? "Shipping" : method === "delivery" ? "Local Delivery" : "Local Meetup";
    const shippingAddressText =
      method === "shipping" || method === "delivery"
        ? fullAddress
        : `Meetup: ${order.meetupArea ?? ""} · ${order.meetupTime ?? ""}`.trim();

    setSubmitting(true);

    // 1. Create the order on the server FIRST. Prices, stock, deposit split and the
    //    order code all come back from create_order(). Stock is not deducted yet.
    let created: CreateOrderResult;
    try {
      const { data, error } = await supabase.rpc("create_order", {
        p_customer_name: order.name,
        p_customer_phone: order.phone,
        p_fulfillment_type: rpcFulfillment,
        p_items: lines.map(({ line }) => ({ product_id: line.productId, size: line.size, quantity: line.qty })),
        p_customer_email: order.email ?? null,
        p_shipping_address: shippingAddressText,
        p_notes: order.notes ?? null,
        p_language: lang,
        p_meetup_payment_mode: method === "meetup" && meetupPay ? meetupPay : null,
      });
      if (error || !data || !(data as CreateOrderResult).order_code) {
        if (!mountedRef.current) return;
        setSubmitting(false);
        const message = error?.message?.trim();
        setFormError(message ? t("checkout.orderError", { message }) : t("checkout.submitError"));
        return;
      }
      created = data as CreateOrderResult;
    } catch (rpcError) {
      // Network failure: the request never reached the server, so no order exists.
      console.warn("create_order request failed.", rpcError);
      if (!mountedRef.current) return;
      setSubmitting(false);
      setFormError(t("checkout.submitError"));
      return;
    }

    const next = toReceipt(created, order, productById);
    // The order exists now, so the bag is done. Clear it before anything else.
    clearBag();
    if (!mountedRef.current) return;
    setReceipt(next);
    setSubmitting(false);
    void reload(true);
    window.scrollTo({ top: 0, behavior: "smooth" });

    // 2. Email the seller with the real server data. If this fails, the order still
    //    stands: we only log a warning and never create a second order.
    const itemLines = next.lines.map(
      (item, index) =>
        `${index + 1}. ${item.name} — Size ${item.size} × ${item.qty} — $${(item.price * item.qty).toFixed(2)}`,
    );
    const money$ = (value: number) => `$${value.toFixed(2)}`;
    const isDelivery = method === "delivery";

    const messageParts = [
      `New FLL Apparel Order - ${next.code}`,
      "",
      `Order ID: ${next.code}`,
      `Name: ${order.name}`,
      `Phone: ${order.phone}`,
      `Email: ${order.email ?? "Not provided"}`,
      "",
      `Fulfillment: ${fulfillmentLabel}`,
      ...(method === "shipping" || method === "delivery"
        ? [`Address: ${fullAddress}`]
        : [`Preferred Fort Lauderdale area: ${order.meetupArea}`, `Preferred day and time: ${order.meetupTime}`]),
      ...(method === "meetup" ? [`Meetup payment: ${meetupPay === "cash" ? "Cash at meetup" : "Pay online"}`] : []),
      "",
      "Items:",
      ...itemLines,
      "",
      `Subtotal: ${money$(next.subtotal)}`,
      `Shipping fee: ${next.shippingFee > 0 ? money$(next.shippingFee) : method === "delivery" ? "None (distance-based delivery fee due on delivery)" : "None"}`,
      `Order total: ${money$(next.total)}`,
      `Amount due now: ${money$(next.dueNow)}${isDelivery ? " (40% deposit)" : ""}`,
      ...(isDelivery || next.balanceDue > 0
        ? [`Remaining balance: ${money$(next.balanceDue)}${isDelivery ? " (60%) + distance-based delivery fee, due on delivery" : ""}`]
        : []),
      "",
      `Order notes: ${order.notes ?? "None"}`,
      `Track order: /tracking?code=${next.code}`,
    ];

    const payload: Record<string, string> = {
      access_key: (import.meta.env.VITE_WEB3FORMS_KEY ?? "").trim(),
      subject: `New FLL Apparel Order - ${next.code}`,
      from_name: "fll.apparel Store",
      ...(order.email ? { replyto: order.email } : {}),
      "Order ID": next.code,
      "Customer Name": order.name,
      Phone: order.phone,
      Email: order.email ?? "Not provided",
      Fulfillment: fulfillmentLabel,
      ...(method === "meetup" ? { "Meetup Payment": meetupPay === "cash" ? "Cash at meetup" : "Pay online" } : {}),
      ...(method === "shipping" || method === "delivery"
        ? {
            Address: order.address ?? "",
            City: order.city ?? "",
            State: order.state ?? "",
            ZIP: order.zip ?? "",
            "Full Address": fullAddress,
          }
        : {
            "Meetup Area": order.meetupArea ?? "",
            "Meetup Day/Time": order.meetupTime ?? "",
          }),
      Items: itemLines.join("\n"),
      Subtotal: money$(next.subtotal),
      "Shipping Fee": next.shippingFee > 0 ? money$(next.shippingFee) : "None",
      "Order Total": money$(next.total),
      "Amount Due Now": `${money$(next.dueNow)}${isDelivery ? " (40% deposit)" : ""}`,
      ...(isDelivery || next.balanceDue > 0 ? { "Remaining Balance": money$(next.balanceDue) } : {}),
      "Order Notes": order.notes ?? "None",
      message: messageParts.join("\n"),
    };

    try {
      if (!payload.access_key) throw new Error("VITE_WEB3FORMS_KEY is missing");
      const response = await fetch(WEB3FORMS_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
      });
      const emailData = (await response.json().catch(() => null)) as { success?: boolean } | null;
      if (!response.ok || !emailData || emailData.success !== true) {
        throw new Error("Web3Forms rejected the order email");
      }
    } catch (emailError) {
      // Do not fail the order: it is already saved under next.code.
      console.warn(`Order ${next.code} was saved, but the seller email was not sent.`, emailError);
    }
  };

  const methodLabel = (value: Method) =>
    value === "shipping"
      ? t("checkout.shipping")
      : value === "delivery"
        ? t("checkout.delivery")
        : t("checkout.meetup");

  /* -------------------- Payment screen (after a successful submit) -------------------- */

  if (receipt) {
    const order = receipt.order;
    const isDelivery = order.fulfillment === "delivery";
    const isMeetup = order.fulfillment === "meetup";
    const isCashMeetup = isMeetup && order.meetupPaymentMode === "cash";
    const lead = isDelivery
      ? t("checkout.paymentLeadDelivery", { amount: money(receipt.dueNow), balance: money(receipt.balanceDue) })
      : isCashMeetup
        ? t("checkout.paymentLeadCash", { amount: money(receipt.dueNow) })
        : t("checkout.paymentLead", { amount: money(receipt.dueNow) });
    const zelleHref = /^https:\/\//.test(PAYMENT.zelleUrl) ? PAYMENT.zelleUrl : null;
    const paypalHref = /^https:\/\//.test(PAYMENT.paypalUrl) ? PAYMENT.paypalUrl : null;

    return (
      <div className="container checkout-page">
        <div className="checkout-head">
          <div>
            <span className="eyebrow">{t("checkout.paymentKicker")}</span>
            <h1 className="page-title">
              {isCashMeetup ? t("checkout.paymentTitleCash") : t("checkout.paymentTitle")}
            </h1>
            <p className="page-sub">{lead}</p>
          </div>
        </div>

        <ol className="checkout-steps" aria-label={t("checkout.paymentKicker")}>
          <li className="checkout-step done">
            <span className="checkout-step-dot">✓</span>
            {t("checkout.stepBag")}
          </li>
          <li className="checkout-step done">
            <span className="checkout-step-dot">✓</span>
            {t("checkout.stepDetails")}
          </li>
          <li className="checkout-step active" aria-current="step">
            <span className="checkout-step-dot">3</span>
            {t("checkout.stepPayment")}
          </li>
        </ol>

        <div className="payment-wrap">
          <section className="pay-main" aria-label={t("checkout.payMethods")}>
            <div className="pay-hero">
              <div className="order-id-box">
                <span className="meta-label">{t("checkout.orderId")}</span>
                <div className="order-id-row">
                  <span className="order-id mono">{receipt.code}</span>
                  <CopyButton
                    value={receipt.code}
                    label={t("checkout.copyOrderId")}
                    copiedLabel={t("checkout.copied")}
                  />
                </div>
                <p className="order-memo">
                  {isCashMeetup ? t("checkout.orderIdAtMeetup") : t("checkout.memoReminder")}
                </p>
                <p className="order-date">{formatDateTime(receipt.date, lang)}</p>
              </div>

              <div className="due-box">
                <span className="meta-label">
                  {isCashMeetup ? t("checkout.dueAtMeetup") : t("checkout.dueNow")}
                </span>
                <span className="due-amount">{money(receipt.dueNow)}</span>
                {isDelivery && (
                  <p className="order-memo">{t("checkout.balanceNote", { balance: money(receipt.balanceDue) })}</p>
                )}
              </div>
            </div>

            {isCashMeetup ? (
              <div className="pay-methods pay-cash-panel">
                <h2 className="panel-title pay-methods-title">{t("checkout.meetupPayCash")}</h2>
                <p className="pay-cash-amount">
                  <span>{t("checkout.dueAtMeetup")}</span>
                  <strong>{money(receipt.total)}</strong>
                </p>
                <p className="pay-cash-body">{t("checkout.meetupCashBody")}</p>
                <p className="pay-cash-rule">{t("checkout.meetupHoldRule")}</p>
              </div>
            ) : (
            <div className="pay-methods">
              <h2 className="panel-title pay-methods-title">{t("checkout.payMethods")}</h2>

              <div className="pay-direct">
                <div className="pay-tiles">
                  <a
                    className="pay-tile pay-tile-cashapp"
                    href={PAYMENT.cashAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${t("checkout.pay.cashapp")} — ${t("checkout.opensNewTab")}`}
                  >
                    <span className="pay-tile-icon">{PAY_ICONS.cashapp}</span>
                    <span className="pay-tile-label">{t("checkout.pay.cashapp")}</span>
                  </a>

                  {zelleHref ? (
                    <a
                      className="pay-tile pay-tile-zelle"
                      href={zelleHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${t("checkout.pay.zelle")} — ${t("checkout.opensNewTab")}`}
                    >
                      <span className="pay-tile-icon">{PAY_ICONS.zelle}</span>
                      <span className="pay-tile-label">{t("checkout.pay.zelle")}</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      className="pay-tile pay-tile-zelle"
                      aria-label={t("checkout.copyZelle")}
                      onClick={() => copyWithNotice(PAYMENT.zelle, t("checkout.noticeZelle", { value: PAYMENT.zelle }))}
                    >
                      <span className="pay-tile-icon">{PAY_ICONS.zelle}</span>
                      <span className="pay-tile-label">{t("checkout.pay.zelle")}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="pay-tile pay-tile-apple"
                    aria-label={t("checkout.copyAppleCash")}
                    onClick={() =>
                      copyWithNotice(PAYMENT.appleCash, t("checkout.noticeAppleCash", { value: PAYMENT.appleCash }))
                    }
                  >
                    <span className="pay-tile-icon">{PAY_ICONS.apple}</span>
                    <span className="pay-tile-label">{t("checkout.pay.apple")}</span>
                  </button>

                  {paypalHref ? (
                    <a
                      className="pay-tile pay-tile-paypal"
                      href={paypalHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${t("checkout.pay.paypal")} — ${t("checkout.opensNewTab")}`}
                    >
                      <span className="pay-tile-icon">{PAY_ICONS.paypal}</span>
                      <span className="pay-tile-label">{t("checkout.pay.paypal")}</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      className="pay-tile pay-tile-paypal"
                      aria-label={t("checkout.copyPaypal")}
                      onClick={() =>
                        copyWithNotice(PAYMENT.paypalEmail, t("checkout.noticePaypal", { value: PAYMENT.paypalEmail }))
                      }
                    >
                      <span className="pay-tile-icon">{PAY_ICONS.paypal}</span>
                      <span className="pay-tile-label">{t("checkout.pay.paypal")}</span>
                    </button>
                  )}

                </div>

                <div className="pay-copy">
                  <p className="pay-copy-title">{t("checkout.tapToCopy")}</p>
                  <div className="pay-copy-grid">
                    <CopyDetail
                      label={t("checkout.pay.cashapp")}
                      value={PAYMENT.cashApp}
                      display={`${PAYMENT.cashApp} (${PAYMENT.cashAppName})`}
                      copyLabel={t("checkout.copyLabel")}
                      copiedLabel={t("checkout.copied")}
                      ariaLabel={t("checkout.copyDetailAria", {
                        label: t("checkout.pay.cashapp"),
                        value: PAYMENT.cashApp,
                      })}
                    />
                    <CopyDetail
                      label={t("checkout.pay.zelle")}
                      value={PAYMENT.zelle}
                      copyLabel={t("checkout.copyLabel")}
                      copiedLabel={t("checkout.copied")}
                      ariaLabel={t("checkout.copyDetailAria", {
                        label: t("checkout.pay.zelle"),
                        value: PAYMENT.zelle,
                      })}
                    />
                    <CopyDetail
                      label={t("checkout.pay.apple")}
                      value={PAYMENT.appleCash}
                      copyLabel={t("checkout.copyLabel")}
                      copiedLabel={t("checkout.copied")}
                      ariaLabel={t("checkout.copyDetailAria", {
                        label: t("checkout.pay.apple"),
                        value: PAYMENT.appleCash,
                      })}
                    />
                    <CopyDetail
                      label={t("checkout.pay.paypal")}
                      value={PAYMENT.paypalEmail}
                      copyLabel={t("checkout.copyLabel")}
                      copiedLabel={t("checkout.copied")}
                      ariaLabel={t("checkout.copyDetailAria", {
                        label: t("checkout.pay.paypal"),
                        value: PAYMENT.paypalEmail,
                      })}
                      wide
                    />
                  </div>
                </div>

                {isMeetup && <p className="pay-hold-rule">{t("checkout.meetupHoldRule")}</p>}
                {isDelivery && <p className="pay-hold-rule">{t("checkout.deliveryAreaNote")}</p>}
              </div>
            </div>
            )}
          </section>

          <section className="pay-order" aria-label={t("checkout.receipt")}>
            <div className="panel-head">
              <h2 className="panel-title">{t("checkout.receipt")}</h2>
              <span className="section-note">
                {receipt.lines.reduce((sum, line) => sum + line.qty, 0)}{" "}
                {t(receipt.lines.reduce((sum, line) => sum + line.qty, 0) === 1 ? "checkout.item" : "checkout.items")}
              </span>
            </div>

            <div className="thankyou-items">
              {receipt.lines.map((line, index) => (
                <div className="thankyou-line" key={`${line.productId}-${line.size}-${index}`}>
                  {line.image && <img src={line.image} alt={line.name} />}
                  <div>
                    <div className="thankyou-name">{line.name}</div>
                    <div className="thankyou-meta">
                      {t("detail.size")} {line.size} × {line.qty}
                    </div>
                  </div>
                  <div className="mono">{money(line.price * line.qty)}</div>
                </div>
              ))}
            </div>

            <div className="thankyou-totals">
              <div className="total-row">
                <span>{t("checkout.subtotal")}</span>
                <span>{money(receipt.subtotal)}</span>
              </div>
              <div className="total-row">
                <span>{t("checkout.shippingFee")}</span>
                <span>
                  {receipt.shippingFee > 0
                    ? money(receipt.shippingFee)
                    : isDelivery
                      ? t("checkout.deliveryFeeNote")
                      : t("checkout.free")}
                </span>
              </div>
              <div className="total-row">
                <span>{t("checkout.total")}</span>
                <span>{money(receipt.total)}</span>
              </div>
              <div className="total-row grand due">
                <span>
                  {isDelivery
                    ? t("checkout.deposit")
                    : isCashMeetup
                      ? t("checkout.dueAtMeetup")
                      : t("checkout.dueNow")}
                </span>
                <span>{money(receipt.dueNow)}</span>
              </div>
              {isDelivery && (
                <p className="order-memo">{t("checkout.balanceNote", { balance: money(receipt.balanceDue) })}</p>
              )}
            </div>

            <div className="thankyou-meta-block">
              <div className="meta-item">
                <span className="meta-label">{t("checkout.fulfillment")}</span>
                <span className="meta-value">{methodLabel(order.fulfillment)}</span>
                {(order.fulfillment === "shipping" || order.fulfillment === "delivery") && (
                  <span className="meta-value">
                    {order.address}
                    <br />
                    {order.city}, {order.state} {order.zip}
                  </span>
                )}
                {order.fulfillment === "meetup" && (
                  <>
                    <span className="meta-value">{order.meetupArea}</span>
                    <span className="meta-value">{order.meetupTime}</span>
                    <span className="meta-value">
                      {isCashMeetup ? t("checkout.metaMeetupCash") : t("checkout.metaMeetupOnline")}
                    </span>
                  </>
                )}
              </div>
              <div className="meta-item">
                <span className="meta-label">{t("checkout.contactLabel")}</span>
                <span className="meta-value">{order.name}</span>
                <span className="meta-value">{order.phone}</span>
                {order.email && <span className="meta-value">{order.email}</span>}
                {order.notes && <span className="meta-value">“{order.notes}”</span>}
              </div>
            </div>

            <div className="thankyou-actions payment-actions">
              <Link to={`/tracking?code=${encodeURIComponent(receipt.code)}`} className="confirm track-order-btn">
                {t("checkout.trackOrder")} →
              </Link>
              <Link to="/shop" className="ghost-btn">
                {t("checkout.continueShopping")} →
              </Link>
            </div>
          </section>
        </div>

        {notice && (
          <div className="pay-toast" role="status" aria-live="polite">
            {notice}
          </div>
        )}
      </div>
    );
  }

  /* -------------------- Checkout form -------------------- */

  return (
    <div className="container checkout-page">
      <div className="checkout-head">
        <div>
          <span className="eyebrow">{t("checkout.kicker")}</span>
          <h1 className="page-title">{t("checkout.title")}</h1>
          <p className="page-sub">{t("checkout.subtitle")}</p>
        </div>
        <Link to="/shop" className="ghost-btn">
          ← {t("checkout.backToDrop")}
        </Link>
      </div>

      {lines.length > 0 && (
        <ol className="checkout-steps" aria-label={t("checkout.kicker")}>
          <li className="checkout-step done">
            <span className="checkout-step-dot">✓</span>
            {t("checkout.stepBag")}
          </li>
          <li className="checkout-step active" aria-current="step">
            <span className="checkout-step-dot">2</span>
            {t("checkout.stepDetails")}
          </li>
          <li className="checkout-step">
            <span className="checkout-step-dot">3</span>
            {t("checkout.stepPayment")}
          </li>
        </ol>
      )}

      {lines.length === 0 ? (
        <div className="checkout-empty">
          <p>{t("checkout.empty")}</p>
          <Link to="/shop" className="ghost-btn">
            {t("checkout.emptyCta")} →
          </Link>
        </div>
      ) : (
        <form className="checkout-grid" onSubmit={handleSubmit} noValidate>
          <div className="checkout-left">
            <div className="panel checkout-panel">
              <div className="panel-head">
                <span className="step">01</span>
                <h2 className="panel-title">{t("checkout.contactInfo")}</h2>
              </div>
              <div className="panel-body">
                <div className="fields" style={{ marginTop: 0 }}>
                  <div className={`field${errors.name ? " invalid" : ""}`}>
                    <label htmlFor="name">{t("checkout.name")} *</label>
                    <input
                      id="name"
                      value={form.name}
                      onChange={(e) => setField("name", e.target.value)}
                      placeholder={t("checkout.namePlaceholder")}
                      autoComplete="name"
                      required
                    />
                  </div>
                  <div className="row2">
                    <div className={`field${errors.phone ? " invalid" : ""}`}>
                      <label htmlFor="phone">{t("checkout.phone")} *</label>
                      <input
                        id="phone"
                        type="tel"
                        value={form.phone}
                        onChange={(e) => setField("phone", e.target.value)}
                        placeholder={t("checkout.phonePlaceholder")}
                        autoComplete="tel"
                        required
                      />
                    </div>
                    <div className={`field${errors.email ? " invalid" : ""}`}>
                      <label htmlFor="email">{t("checkout.email")} *</label>
                      <input
                        id="email"
                        type="email"
                        value={form.email}
                        onChange={(e) => setField("email", e.target.value)}
                        placeholder={t("checkout.emailPlaceholder")}
                        autoComplete="email"
                        inputMode="email"
                        aria-describedby="email-help"
                        required
                      />
                      <span id="email-help" className="field-help">
                        {t("checkout.emailHelp")}
                      </span>
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="notes">{t("checkout.notes")}</label>
                    <textarea
                      id="notes"
                      value={form.notes}
                      onChange={(e) => setField("notes", e.target.value)}
                      placeholder={t("checkout.notesPlaceholder")}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="panel checkout-panel">
              <div className="panel-head">
                <span className="step">02</span>
                <h2 className="panel-title">{t("checkout.deliveryMethod")}</h2>
              </div>
              <div className="panel-body">
                <div className="method-list">
                  {(
                    [
                      {
                        key: "shipping",
                        title: t("checkout.shipping"),
                        note: t("checkout.shippingNote"),
                        price: `+${money(STORE_CONFIG.shippingFee)}`,
                      },
                      {
                        key: "delivery",
                        title: t("checkout.delivery"),
                        note: t("checkout.deliveryNote"),
                        price: t("checkout.depositTag"),
                      },
                      {
                        key: "meetup",
                        title: t("checkout.meetup"),
                        note: t("checkout.meetupNote"),
                        price: t("checkout.free"),
                      },
                    ] as { key: Method; title: string; note: string; price: string }[]
                  ).map((option) => (
                    <button
                      key={option.key}
                      type="button"
                      className={`method-card${method === option.key ? " active" : ""}`}
                      aria-pressed={method === option.key}
                      onClick={() => chooseMethod(option.key)}
                    >
                      <span className="method-check" aria-hidden="true" />
                      <div className="method-copy">
                        <div className="method-title">{option.title}</div>
                        <div className="method-note">{option.note}</div>
                      </div>
                      <div className="method-price">{option.price}</div>
                    </button>
                  ))}
                </div>

                <div className="fields" style={{ marginTop: 16 }}>
                  {(method === "shipping" || method === "delivery") && (
                    <>
                      <div className={`field${errors.address ? " invalid" : ""}`}>
                        <label htmlFor="address">
                          {method === "shipping" ? t("checkout.streetAddress") : t("checkout.deliveryAddress")} *
                        </label>
                        <input
                          id="address"
                          value={form.address}
                          onChange={(e) => setField("address", e.target.value)}
                          placeholder={
                            method === "shipping"
                              ? t("checkout.streetAddressPlaceholder")
                              : t("checkout.deliveryAddressPlaceholder")
                          }
                          autoComplete="street-address"
                          required
                        />
                      </div>
                      <div className="row3">
                        <div className={`field${errors.city ? " invalid" : ""}`}>
                          <label htmlFor="city">{t("checkout.city")} *</label>
                          <input
                            id="city"
                            value={form.city}
                            onChange={(e) => setField("city", e.target.value)}
                            placeholder={t("checkout.cityPlaceholder")}
                            autoComplete="address-level2"
                            required
                          />
                        </div>
                        <div className={`field${errors.state ? " invalid" : ""}`}>
                          <label htmlFor="state">{t("checkout.state")} *</label>
                          <select
                            id="state"
                            value={form.state}
                            onChange={(e) => setField("state", e.target.value)}
                            autoComplete="address-level1"
                            required
                          >
                            <option value="">{t("checkout.statePlaceholder")}</option>
                            {STATES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className={`field${errors.zip ? " invalid" : ""}`}>
                          <label htmlFor="zip">{t("checkout.zip")} *</label>
                          <input
                            id="zip"
                            value={form.zip}
                            onChange={(e) => setField("zip", e.target.value)}
                            placeholder={t("checkout.zipPlaceholder")}
                            autoComplete="postal-code"
                            inputMode="numeric"
                            required
                          />
                        </div>
                      </div>
                    </>
                  )}

                  {method === "delivery" && (
                    <div className="checkout-mode-note">
                      <strong>{t("checkout.deliveryDepositTitle")}</strong>
                      <p>{t("checkout.deliveryDepositBody")}</p>
                      <p className="checkout-area-note">{t("checkout.deliveryAreaNote")}</p>
                    </div>
                  )}

                  {method === "meetup" && (
                    <>
                      <div className="row2">
                        <div className={`field${errors.meetupArea ? " invalid" : ""}`}>
                          <label htmlFor="meetupArea">{t("checkout.meetupCity")} *</label>
                          <input
                            id="meetupArea"
                            value={form.meetupArea}
                            onChange={(e) => setField("meetupArea", e.target.value)}
                            placeholder={t("checkout.meetupCityPlaceholder")}
                            required
                          />
                        </div>
                        <div className={`field${errors.meetupTime ? " invalid" : ""}`}>
                          <label htmlFor="meetupTime">{t("checkout.meetupTime")} *</label>
                          <input
                            id="meetupTime"
                            value={form.meetupTime}
                            onChange={(e) => setField("meetupTime", e.target.value)}
                            placeholder={t("checkout.meetupTimePlaceholder")}
                            required
                          />
                        </div>
                      </div>
                      <div className="field">
                        <span className="field-label" id="meetup-pay-label">
                          {t("checkout.meetupPay")} *
                        </span>
                        <div
                          className={`meetup-pay${errors.meetupPay ? " invalid" : ""}`}
                          role="radiogroup"
                          aria-labelledby="meetup-pay-label"
                        >
                          <button
                            type="button"
                            role="radio"
                            aria-checked={meetupPay === "cash"}
                            className={`meetup-pay-opt${meetupPay === "cash" ? " active" : ""}`}
                            onClick={() => chooseMeetupPay("cash")}
                          >
                            <span className="meetup-pay-dot" aria-hidden="true" />
                            <span className="meetup-pay-copy">
                              <span className="meetup-pay-title">{t("checkout.meetupPayCash")}</span>
                              <span className="meetup-pay-note">{t("checkout.meetupPayCashNote")}</span>
                            </span>
                          </button>
                          <button
                            type="button"
                            role="radio"
                            aria-checked={meetupPay === "online"}
                            className={`meetup-pay-opt${meetupPay === "online" ? " active" : ""}`}
                            onClick={() => chooseMeetupPay("online")}
                          >
                            <span className="meetup-pay-dot" aria-hidden="true" />
                            <span className="meetup-pay-copy">
                              <span className="meetup-pay-title">{t("checkout.meetupPayOnline")}</span>
                              <span className="meetup-pay-note">{t("checkout.meetupPayOnlineNote")}</span>
                            </span>
                          </button>
                        </div>
                      </div>
                      <div className="checkout-mode-note">
                        <strong>
                          {meetupPay === "cash"
                            ? t("checkout.meetupPayCash")
                            : meetupPay === "online"
                              ? t("checkout.meetupPayOnline")
                              : t("checkout.meetupPay")}
                        </strong>
                        {meetupPay === "cash" && <p>{t("checkout.meetupCashBody")}</p>}
                        {meetupPay === "online" && <p>{t("checkout.meetupOnlineBody")}</p>}
                        <p className="checkout-hold-rule">{t("checkout.meetupHoldRule")}</p>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          <aside className="summary">
            <div className="summary-head">
              <h2 className="panel-title" style={{ margin: 0 }}>
                {t("checkout.summary")}
              </h2>
              <span className="section-note">
                {lines.reduce((s, e) => s + e.line.qty, 0)}{" "}
                {t(lines.reduce((s, e) => s + e.line.qty, 0) === 1 ? "checkout.item" : "checkout.items")}
              </span>
            </div>

            <div className="summary-body">
              <div className="summary-lines">
                {lines.map(({ line, product }) => {
                  const count = stock[product.id]?.[line.size] ?? 0;
                  return (
                    <div className="line" key={`${line.productId}-${line.size}`}>
                      <div className="line-media">
                        <img src={product.image} alt={product.name} />
                      </div>
                      <div>
                        <div className="line-name">{product.name}</div>
                        <div className="line-meta">
                          {t("detail.size")} {line.size} × {line.qty} ·{" "}
                          {count > 0 ? t("product.inStock") : t("product.soldOut")}
                        </div>
                        <button
                          type="button"
                          className="remove-btn"
                          onClick={() => removeLine(line.productId, line.size)}
                        >
                          {t("checkout.remove")}
                        </button>
                      </div>
                      <div className="line-price">{money(product.price * line.qty)}</div>
                    </div>
                  );
                })}
              </div>

              <div className="totals">
                <div className="total-row">
                  <span>{t("checkout.subtotal")}</span>
                  <span>{money(subtotal)}</span>
                </div>
                <div className="total-row">
                  <span>{t("checkout.shippingFee")}</span>
                  <span>
                    {method === "shipping"
                      ? money(shippingFee)
                      : method === "delivery"
                        ? t("checkout.deliveryFeeNote")
                        : t("checkout.free")}
                  </span>
                </div>
                <div className="total-row">
                  <span>{t("checkout.total")}</span>
                  <span>{money(total)}</span>
                </div>
                <div className="total-row grand due">
                  <span>{method === "delivery" ? t("checkout.deposit") : t("checkout.dueNow")}</span>
                  <span>{money(dueNow)}</span>
                </div>
                {method === "delivery" && (
                  <p className="order-memo">
                    {t("checkout.balanceNote", { balance: money(balanceDue) })}
                  </p>
                )}
              </div>

              {formError && (
                <p className="form-error" role="alert">
                  {formError}
                </p>
              )}

              <button type="submit" className="confirm" disabled={submitting || lines.length === 0}>
                {submitting
                  ? t("checkout.submitting")
                  : `${t("checkout.submit")} — ${money(dueNow)}`}
              </button>
              <p className="secure-note">{t("checkout.secureNote")}</p>
            </div>
          </aside>
        </form>
      )}
    </div>
  );
}
