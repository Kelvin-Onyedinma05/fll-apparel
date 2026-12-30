// FLL APPAREL — send-order-email
// Supabase Edge Function (Deno). Called by a Database Webhook on public.orders
// (INSERT + UPDATE). Sends the buyer an email with Resend. Server-side only:
// it never runs in the browser or on Vercel.
//
// Required secrets (Edge Functions -> Secrets):
//   WEBHOOK_SECRET          shared secret; the webhook must send it as header x-webhook-secret
//   RESEND_API_KEY          Resend API key
//   FROM_EMAIL              e.g. "FLL Apparel <orders@yourdomain.com>"
//   REPLY_TO_EMAIL          e.g. "fll.apparel@gmail.com"
//   SITE_URL                e.g. "https://www.fllapparel.com" (defaults to this)
//   SUPABASE_SECRET_KEYS    (or SUPABASE_SERVICE_ROLE_KEY) admin key for order_email_logs / order_items
// SUPABASE_URL is provided by Supabase automatically.

import { createClient } from "npm:@supabase/supabase-js@2";
import { getMeetupHoldDeadline, type HoldLang } from "../_shared/businessHours.ts";

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const DEFAULT_SITE_URL = "https://www.fllapparel.com";

// Keep in sync with PAYMENT in src/data.ts.
const PAYMENT = {
  cashApp: "$v6pe",
  cashAppName: "david",
  zelle: "954-740-1017",
  appleCash: "+1 (954) 408-5335",
  paypalEmail: "yessirnewonelol@gmail.com",
};

const HOLD_RULE: Record<HoldLang, string> = {
  en: "Unconfirmed meetup holds are kept for 2 business hours (8:00 AM – 10:00 PM ET daily, incl. weekends) and may be released after that.",
  es: "Las reservas para entrega en persona se mantienen por 2 horas hábiles (8:00 AM – 10:00 PM ET todos los días, incl. fines de semana) para confirmar la hora y el lugar; de lo contrario, pueden liberarse.",
};

const DELIVERY_AREA: Record<HoldLang, string> = {
  en: "Local delivery area — confirmed before approving your 40% deposit.",
  es: "Zona de entrega local — se confirma la distancia antes de aprobar tu depósito del 40%.",
};

const HOLD_RULE_SHORT: Record<HoldLang, string> = {
  en: "2 business hours (8:00 AM – 10:00 PM ET daily, incl. weekends)",
  es: "2 horas hábiles (8:00 AM – 10:00 PM ET todos los días, incl. fines de semana)",
};

type OrderItemRow = {
  product_title: string | null;
  size: string | null;
  quantity: number | null;
  unit_price: number | string | null;
  line_total: number | string | null;
};

type OrderRecord = {
  id: string;
  order_code: string;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  fulfillment_type: string | null;
  shipping_address: string | null;
  notes: string | null;
  subtotal: number | string | null;
  shipping_fee: number | string | null;
  total: number | string | null;
  amount_due_now: number | string | null;
  balance_due: number | string | null;
  status: string | null;
  payment_method: string | null;
  tracking_number: string | null;
  stock_deducted: boolean | null;
  hold_active: boolean | null;
  language: string | null;
  meetup_payment_mode: string | null;
  held_at: string | null;
};

type WebhookPayload = {
  type?: string;
  table?: string;
  schema?: string;
  record?: OrderRecord | null;
  old_record?: Partial<OrderRecord> | null;
};

/* ------------------------------ small helpers ------------------------------ */

function respond(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** Constant-time compare, so the webhook secret cannot be guessed byte by byte. */
function safeEqual(a: string, b: string): boolean {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  let diff = left.length ^ right.length;
  const len = Math.max(left.length, right.length);
  for (let i = 0; i < len; i += 1) {
    diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  }
  return diff === 0;
}

function money(value: number | string | null | undefined): string {
  const n = typeof value === "number" ? value : Number(value ?? 0);
  return `$${(Number.isFinite(n) ? n : 0).toFixed(2)}`;
}

function num(value: number | string | null | undefined): number {
  const n = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Reads the active admin key: SUPABASE_SECRET_KEYS is a JSON dictionary; prefer
 * "default", otherwise use the first usable key. Falls back to
 * SUPABASE_SERVICE_ROLE_KEY only when SUPABASE_SECRET_KEYS is absent or unusable.
 */
function resolveAdminKey(): string | null {
  const raw = (Deno.env.get("SUPABASE_SECRET_KEYS") ?? "").trim();
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const dict = parsed as Record<string, unknown>;
        const readKey = (value: unknown): string | null => {
          if (typeof value === "string") return value.trim() || null;
          if (value && typeof value === "object") {
            const obj = value as Record<string, unknown>;
            for (const field of ["secret", "key", "value", "token"]) {
              const found = readKey(obj[field]);
              if (found) return found;
            }
          }
          return null;
        };
        const preferred = readKey(dict.default);
        if (preferred) return preferred;
        for (const name of Object.keys(dict)) {
          const found = readKey(dict[name]);
          if (found) return found;
        }
      }
      console.warn("[send-order-email] SUPABASE_SECRET_KEYS is set but has no usable key; trying SUPABASE_SERVICE_ROLE_KEY.");
    } catch {
      console.warn("[send-order-email] SUPABASE_SECRET_KEYS is not valid JSON; trying SUPABASE_SERVICE_ROLE_KEY.");
    }
  }
  const fallback = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "").trim();
  return fallback || null;
}

/* ------------------------------ email HTML ------------------------------ */

const p = (html: string, style = ""): string =>
  `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#111111;${style}">${html}</p>`;

const noteBox = (html: string): string =>
  `<div style="margin:0 0 14px;padding:12px 14px;background:#f7f7f5;border-left:3px solid #111111;border-radius:8px;font-size:14px;line-height:1.6;color:#333333">${html}</div>`;

const button = (url: string, label: string): string =>
  `<p style="margin:18px 0 6px"><a href="${esc(url)}" style="display:inline-block;background:#111111;color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;letter-spacing:0.06em;text-transform:uppercase;padding:12px 20px;border-radius:999px">${esc(label)}</a></p>`;

function itemsTable(items: OrderItemRow[], lang: HoldLang): string {
  if (items.length === 0) return "";
  const rows = items
    .map((item) => {
      const qty = Math.max(0, Math.round(num(item.quantity)));
      const lineTotal = num(item.line_total) || num(item.unit_price) * qty;
      const sizeLabel = lang === "es" ? "Talla" : "Size";
      return `<tr>
  <td style="padding:9px 0;border-bottom:1px solid #ededed;font-size:14px;line-height:1.45;color:#111111">
    <strong>${esc(item.product_title ?? "Item")}</strong><br />
    <span style="color:#52525b;font-size:13px">${sizeLabel} ${esc(item.size ?? "")} × ${qty}</span>
  </td>
  <td style="padding:9px 0;border-bottom:1px solid #ededed;font-size:14px;color:#111111;text-align:right;white-space:nowrap;vertical-align:top">${money(lineTotal)}</td>
</tr>`;
    })
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 14px">${rows}</table>`;
}

function totalsTable(rows: [string, string][], strongLast = true): string {
  const html = rows
    .map(([label, value], index) => {
      const strong = strongLast && index === rows.length - 1;
      return `<tr>
  <td style="padding:4px 0;font-size:${strong ? "15px" : "14px"};color:${strong ? "#111111" : "#52525b"};font-weight:${strong ? "700" : "400"}">${esc(label)}</td>
  <td style="padding:4px 0;font-size:${strong ? "15px" : "14px"};color:#111111;font-weight:${strong ? "700" : "500"};text-align:right">${esc(value)}</td>
</tr>`;
    })
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 14px">${html}</table>`;
}

function paymentMethodsBox(lang: HoldLang, code: string): string {
  const hint =
    lang === "es"
      ? `Incluye tu Order ID <strong>${esc(code)}</strong> en la nota del pago.`
      : `Include your Order ID <strong>${esc(code)}</strong> in the payment note.`;
  return noteBox(
    [
      `Cash App: <strong>${esc(PAYMENT.cashApp)}</strong> (${esc(PAYMENT.cashAppName)})`,
      `Zelle: <strong>${esc(PAYMENT.zelle)}</strong>`,
      `Apple Cash: <strong>${esc(PAYMENT.appleCash)}</strong>`,
      `PayPal: <strong>${esc(PAYMENT.paypalEmail)}</strong>`,
      hint,
    ].join("<br />"),
  );
}

function layout(title: string, body: string, lang: HoldLang): string {
  return `<!doctype html>
<html lang="${lang === "es" ? "es" : "en"}">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#f4f4f2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#111111">
<div style="max-width:560px;margin:0 auto;padding:24px 14px">
  <div style="background:#111111;color:#ffffff;border-radius:14px 14px 0 0;padding:16px 22px;font-weight:800;letter-spacing:0.14em;font-size:14px">FLL APPAREL</div>
  <div style="background:#ffffff;border-radius:0 0 14px 14px;padding:24px 22px">${body}</div>
  <p style="text-align:center;font-size:11px;color:#8a8a91;margin:16px 0 0">FLL Apparel · Fort Lauderdale, FL</p>
</div>
</body>
</html>`;
}

/* ------------------------------ email copy ------------------------------ */

function buildEmail(
  order: OrderRecord,
  items: OrderItemRow[],
  eventKey: string,
  lang: HoldLang,
  siteUrl: string,
  wasOnHold: boolean,
): { subject: string; html: string } {
  const code = order.order_code;
  const firstName = (order.customer_name ?? "").trim().split(/\s+/)[0] || "";
  const total = money(order.total);
  const dueNow = money(order.amount_due_now);
  const balance = money(order.balance_due);
  const trackingUrl = `${siteUrl}/tracking?code=${encodeURIComponent(code)}`;
  const trackingButton = button(trackingUrl, lang === "es" ? "Rastrear mi pedido" : "Track my order");
  const holdRule = HOLD_RULE[lang];
  const deliveryArea = DELIVERY_AREA[lang];

  const isDelivery = order.fulfillment_type === "local_delivery";
  const isMeetup = order.fulfillment_type === "local_meetup";
  const cashMeetup = isMeetup && order.meetup_payment_mode === "cash";
  const cashDue = cashMeetup && order.stock_deducted !== true;

  let subject = "";
  let heading = "";
  const parts: string[] = [];

  switch (eventKey) {
    case "order_received": {
      subject = lang === "es" ? `Pedido ${code} recibido — FLL Apparel` : `Order ${code} received — FLL Apparel`;
      heading = lang === "es" ? `¡Gracias${firstName ? `, ${firstName}` : ""}! Recibimos tu pedido.` : `Thanks${firstName ? `, ${firstName}` : ""}! Your order is in.`;
      if (order.fulfillment_type === "shipping") {
        parts.push(
          p(
            lang === "es"
              ? `Recibimos tu pedido <strong>${esc(code)}</strong>. Paga <strong>${esc(total)}</strong> ahora (artículos + envío fijo de $10 en EE. UU.) para reservar tu stock.`
              : `We received order <strong>${esc(code)}</strong>. Pay <strong>${esc(total)}</strong> now (items + $10 flat US shipping) to lock in your stock.`,
          ),
          paymentMethodsBox(lang, code),
          noteBox(
            lang === "es"
              ? "Enviamos con USPS Priority (2–4 días). Te mandamos el número de seguimiento por mensaje de texto y por correo."
              : "We ship with USPS Priority (2–4 days). We send your tracking number by text and email.",
          ),
        );
      } else if (isDelivery) {
        parts.push(
          p(
            lang === "es"
              ? `Recibimos tu pedido <strong>${esc(code)}</strong>. Paga ahora el depósito del 40%: <strong>${esc(dueNow)}</strong>. El 60% restante (<strong>${esc(balance)}</strong>) más la tarifa de entrega según la distancia se paga al recibir.`
              : `We received order <strong>${esc(code)}</strong>. Pay the 40% deposit now: <strong>${esc(dueNow)}</strong>. The remaining 60% (<strong>${esc(balance)}</strong>) plus the distance-based delivery fee is due at drop-off.`,
          ),
          noteBox(esc(deliveryArea)),
          paymentMethodsBox(lang, code),
        );
      } else if (cashMeetup) {
        parts.push(
          p(
            lang === "es"
              ? `Recibimos tu pedido <strong>${esc(code)}</strong>. Paga <strong>${esc(total)}</strong> en efectivo en el meetup. No necesitas pago en línea.`
              : `We received order <strong>${esc(code)}</strong>. Bring <strong>${esc(total)}</strong> in cash to the meetup. No online payment is needed.`,
          ),
          p(lang === "es" ? "David te escribirá para confirmar la hora y el lugar." : "David will text to confirm time & spot."),
          noteBox(esc(holdRule)),
        );
      } else {
        parts.push(
          p(
            lang === "es"
              ? `Recibimos tu pedido <strong>${esc(code)}</strong>. Paga <strong>${esc(total)}</strong> en línea para reservar tu stock.`
              : `We received order <strong>${esc(code)}</strong>. Pay <strong>${esc(total)}</strong> online to lock in your stock.`,
          ),
          paymentMethodsBox(lang, code),
          noteBox(esc(holdRule)),
        );
      }
      break;
    }

    case "meetup_hold": {
      const deadlineLabel = getMeetupHoldDeadline(order.held_at, new Date(), lang).label;
      subject = lang === "es" ? `Tu pedido ${code} está apartado — FLL Apparel` : `Order ${code} is on hold — FLL Apparel`;
      heading = lang === "es" ? "Tus artículos están apartados" : "Your items are on hold";
      parts.push(
        p(
          deadlineLabel
            ? lang === "es"
              ? `Tu pedido <strong>${esc(code)}</strong> está apartado. Límite del apartado: <strong>${esc(deadlineLabel)}</strong>.`
              : `Order <strong>${esc(code)}</strong> is on hold. Hold deadline: <strong>${esc(deadlineLabel)}</strong>.`
            : lang === "es"
              ? `Tu pedido <strong>${esc(code)}</strong> está apartado por ${esc(HOLD_RULE_SHORT[lang])}.`
              : `Order <strong>${esc(code)}</strong> is on hold for ${esc(HOLD_RULE_SHORT[lang])}.`,
        ),
        noteBox(esc(holdRule)),
      );
      if (cashMeetup) {
        parts.push(
          p(
            lang === "es"
              ? `Paga <strong>${esc(total)}</strong> en efectivo en el meetup. David te escribirá para confirmar la hora y el lugar.`
              : `Bring <strong>${esc(total)}</strong> in cash to the meetup. David will text to confirm time & spot.`,
          ),
        );
      } else {
        parts.push(
          p(lang === "es" ? "Puedes pagar ahora con:" : "You can pay now with:"),
          paymentMethodsBox(lang, code),
        );
      }
      break;
    }

    case "paid": {
      subject = lang === "es" ? `Pago recibido para ${code} — FLL Apparel` : `Payment received for ${code} — FLL Apparel`;
      heading = lang === "es" ? "Pago recibido — ¡gracias!" : "Payment received — thank you!";
      if (order.fulfillment_type === "shipping") {
        parts.push(
          p(
            lang === "es"
              ? `Confirmamos tu pago de <strong>${esc(total)}</strong>. Tu stock está reservado y estamos preparando tu envío.`
              : `Your payment of <strong>${esc(total)}</strong> is confirmed. Your stock is locked and we are preparing your shipment.`,
          ),
          paymentMethodNote(order, lang),
        );
      } else if (isDelivery) {
        parts.push(
          p(
            lang === "es"
              ? `Confirmamos tu depósito del 40%: <strong>${esc(dueNow)}</strong>.`
              : `Your 40% deposit of <strong>${esc(dueNow)}</strong> is confirmed.`,
          ),
          noteBox(
            lang === "es"
              ? `Saldo pendiente al recibir: <strong>${esc(balance)}</strong> (60% restante) + tarifa de entrega según la distancia.`
              : `Remaining balance due at drop-off: <strong>${esc(balance)}</strong> (60%) plus the distance-based delivery fee.`,
          ),
          paymentMethodNote(order, lang),
        );
      } else {
        parts.push(
          p(
            lang === "es"
              ? `Confirmamos tu pago de <strong>${esc(total)}</strong>. Estamos cerrando los detalles de tu entrega en persona.`
              : `Your payment of <strong>${esc(total)}</strong> is confirmed. We are finalizing your meetup handoff.`,
          ),
          paymentMethodNote(order, lang),
        );
      }
      break;
    }

    case "ready_for_pickup": {
      subject = lang === "es" ? `Tu pedido ${code} está listo — FLL Apparel` : `Order ${code} is ready — FLL Apparel`;
      if (isDelivery) {
        heading = lang === "es" ? "Tu pedido va en camino" : "Your order is out for delivery";
        parts.push(
          p(
            lang === "es"
              ? `Tu pedido <strong>${esc(code)}</strong> salió para entrega.`
              : `Order <strong>${esc(code)}</strong> is out for delivery.`,
          ),
          noteBox(
            lang === "es"
              ? `Ten listo el saldo de <strong>${esc(balance)}</strong> al recibir (60% restante) + tarifa de entrega según la distancia.`
              : `Please have the remaining balance of <strong>${esc(balance)}</strong> ready at drop-off (60%) plus the distance-based delivery fee.`,
          ),
        );
      } else {
        heading = lang === "es" ? "Tu pedido está listo para entregar" : "Your order is ready for handoff";
        parts.push(
          p(
            lang === "es"
              ? `Tu pedido <strong>${esc(code)}</strong> está listo para el meetup.`
              : `Order <strong>${esc(code)}</strong> is ready for the meetup handoff.`,
          ),
        );
        if (cashDue) {
          parts.push(
            p(
              lang === "es"
                ? `Trae <strong>${esc(total)}</strong> en efectivo.`
                : `Bring <strong>${esc(total)}</strong> in cash.`,
            ),
          );
        } else {
          parts.push(p(lang === "es" ? "Ya está pagado. No debes nada más." : "Already paid — nothing else is due."));
        }
      }
      break;
    }

    case "shipped": {
      subject = lang === "es" ? `Pedido ${code} enviado — FLL Apparel` : `Order ${code} shipped — FLL Apparel`;
      heading = lang === "es" ? "Tu pedido va en camino" : "Your order is on the way";
      parts.push(
        p(
          lang === "es"
            ? `Tu pedido <strong>${esc(code)}</strong> fue enviado.`
            : `Order <strong>${esc(code)}</strong> has shipped.`,
        ),
        order.tracking_number
          ? noteBox(
              lang === "es"
                ? `Número de seguimiento: <strong>${esc(order.tracking_number)}</strong>`
                : `Tracking number: <strong>${esc(order.tracking_number)}</strong>`,
            )
          : "",
      );
      break;
    }

    case "shipped_tracking": {
      subject =
        lang === "es" ? `Seguimiento agregado para ${code} — FLL Apparel` : `Tracking added for ${code} — FLL Apparel`;
      heading = lang === "es" ? "Agregamos tu número de seguimiento" : "Your tracking number is ready";
      parts.push(
        p(
          lang === "es"
            ? `Tu pedido <strong>${esc(code)}</strong> ya tiene seguimiento.`
            : `Order <strong>${esc(code)}</strong> now has a tracking number.`,
        ),
        noteBox(
          lang === "es"
            ? `Número de seguimiento: <strong>${esc(order.tracking_number ?? "")}</strong>`
            : `Tracking number: <strong>${esc(order.tracking_number ?? "")}</strong>`,
        ),
      );
      break;
    }

    case "completed": {
      subject =
        lang === "es" ? `Pedido ${code} completado — gracias — FLL Apparel` : `Order ${code} completed — thank you — FLL Apparel`;
      heading = lang === "es" ? "¡Gracias! Tu pedido está completo" : "Thank you! Your order is complete";
      parts.push(
        p(
          lang === "es"
            ? `El pedido <strong>${esc(code)}</strong> está completado y pagado en su totalidad.`
            : `Order <strong>${esc(code)}</strong> is completed and paid in full.`,
        ),
        paymentMethodNote(order, lang),
      );
      if (isDelivery && order.balance_payment_method) {
        parts.push(
          p(
            lang === "es"
              ? `Saldo pagado con: <strong>${esc(order.balance_payment_method)}</strong>`
              : `Balance paid with: <strong>${esc(order.balance_payment_method)}</strong>`,
          ),
        );
      }
      break;
    }

    case "cancelled": {
      subject = lang === "es" ? `Pedido ${code} cancelado — FLL Apparel` : `Order ${code} cancelled — FLL Apparel`;
      heading = lang === "es" ? "Tu pedido fue cancelado" : "Your order was cancelled";
      parts.push(
        p(
          lang === "es"
            ? `El pedido <strong>${esc(code)}</strong> fue cancelado.`
            : `Order <strong>${esc(code)}</strong> was cancelled.`,
        ),
        wasOnHold
          ? p(lang === "es" ? "El apartado para meetup fue liberado." : "The meetup hold has been released.")
          : "",
        p(
          lang === "es"
            ? "Si ya enviaste un pago, David te escribirá personalmente para coordinar tu reembolso."
            : "If you already sent a payment, David will follow up with you directly about a refund.",
        ),
      );
      break;
    }

    default: {
      return { subject: "", html: "" };
    }
  }

  // Shared blocks: items, totals, tracking button.
  const totals: [string, string][] = [];
  totals.push([lang === "es" ? "Subtotal" : "Subtotal", money(order.subtotal)]);
  if (num(order.shipping_fee) > 0) {
    totals.push([lang === "es" ? "Envío (EE. UU.)" : "Shipping (US)", money(order.shipping_fee)]);
  }
  if (eventKey === "cancelled") {
    totals.push([lang === "es" ? "Total del pedido" : "Order total", total]);
  } else if (order.status === "completed") {
    totals.push([lang === "es" ? "Pagado en su totalidad" : "Paid in full", total]);
  } else if (isDelivery) {
    totals.push([lang === "es" ? "Total del pedido" : "Order total", total]);
    totals.push([lang === "es" ? "Depósito del 40% ahora" : "40% deposit now", dueNow]);
    totals.push([lang === "es" ? "Saldo al recibir (60%)" : "Balance at drop-off (60%)", balance]);
  } else if (cashDue) {
    totals.push([lang === "es" ? "Efectivo a pagar en el meetup" : "Cash due at meetup", total]);
  } else {
    totals.push([lang === "es" ? "Total del pedido" : "Order total", total]);
    totals.push([lang === "es" ? "Monto a pagar ahora" : "Amount due now", dueNow]);
  }

  const body = [
    `<h1 style="margin:0 0 14px;font-size:22px;line-height:1.2;font-weight:800;color:#111111">${esc(heading)}</h1>`,
    ...parts,
    itemsTable(items, lang),
    totalsTable(totals),
    eventKey === "cancelled" || eventKey === "completed" ? "" : trackingButton,
    eventKey === "cancelled"
      ? ""
      : p(
          lang === "es"
            ? `Guarda tu Order ID: <strong>${esc(code)}</strong>.`
            : `Keep your Order ID: <strong>${esc(code)}</strong>.`,
          "font-size:13px;color:#52525b;margin-top:14px",
        ),
  ]
    .filter(Boolean)
    .join("");

  return { subject, html: layout(subject, body, lang) };
}

function paymentMethodNote(order: OrderRecord, lang: HoldLang): string {
  if (!order.payment_method) return "";
  return p(
    lang === "es"
      ? `Método de pago: <strong>${esc(order.payment_method)}</strong>`
      : `Payment method: <strong>${esc(order.payment_method)}</strong>`,
    "font-size:13px;color:#52525b",
  );
}

/* ------------------------------ handler ------------------------------ */

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== "POST") {
    return respond(405, { error: "Method not allowed" });
  }

  // 1. Webhook secret.
  const expectedSecret = (Deno.env.get("WEBHOOK_SECRET") ?? "").trim();
  const givenSecret = (req.headers.get("x-webhook-secret") ?? "").trim();
  if (!expectedSecret || !givenSecret || !safeEqual(givenSecret, expectedSecret)) {
    console.error("[send-order-email] Rejected: x-webhook-secret does not match WEBHOOK_SECRET.");
    return respond(401, { error: "Unauthorized" });
  }

  // 2. Parse the Database Webhook payload.
  let payload: WebhookPayload;
  try {
    payload = (await req.json()) as WebhookPayload;
  } catch {
    return respond(400, { error: "Invalid JSON body" });
  }
  const record = payload.record;
  const oldRecord: Partial<OrderRecord> = payload.old_record ?? {};
  if (!record || !record.id || !record.order_code) {
    return respond(200, { skipped: "no order record" });
  }

  // 3. Which email is this?
  const type = String(payload.type ?? "").toUpperCase();
  let eventKey: string | null = null;
  if (type === "INSERT") {
    eventKey = "order_received";
  } else if (type === "UPDATE") {
    const statusChanged = oldRecord.status !== record.status;
    const trackingAdded =
      record.status === "shipped" && !oldRecord.tracking_number && Boolean(record.tracking_number);
    if (statusChanged) {
      eventKey = String(record.status); // one email per status change, including "shipped"
    } else if (trackingAdded) {
      eventKey = "shipped_tracking";
    }
  }
  if (!eventKey) {
    return respond(200, { skipped: "no status change" });
  }

  // 4. No email on file -> nothing to send.
  const email = (record.customer_email ?? "").trim();
  if (!email) {
    return respond(200, { skipped: "no customer email", event_key: eventKey });
  }

  // 5. Admin key + client.
  const supabaseUrl = (Deno.env.get("SUPABASE_URL") ?? "").trim();
  const adminKey = resolveAdminKey();
  if (!supabaseUrl || !adminKey) {
    console.error(
      "[send-order-email] Admin key missing. Set SUPABASE_SECRET_KEYS (preferred) or SUPABASE_SERVICE_ROLE_KEY in Edge Function secrets.",
    );
    return respond(500, { error: "Admin key is not configured" });
  }
  const db = createClient(supabaseUrl, adminKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 6. Deduplicate: claim (order_id, event_key) in public.order_email_logs.
  const { error: claimError } = await db.from("order_email_logs").insert({
    order_id: record.id,
    event_key: eventKey,
    recipient_email: email,
    status: "pending",
  });
  if (claimError) {
    if (claimError.code === "23505") {
      return respond(200, { skipped: "already sent", event_key: eventKey });
    }
    console.error(`[send-order-email] Could not write order_email_logs for ${record.order_code} (${eventKey}): ${claimError.message}`);
    return respond(500, { error: "Could not claim email log" });
  }
  const releaseClaim = async (): Promise<void> => {
    const { error } = await db
      .from("order_email_logs")
      .delete()
      .eq("order_id", record.id)
      .eq("event_key", eventKey);
    if (error) {
      console.error(`[send-order-email] Could not release email log ${record.order_code} (${eventKey}): ${error.message}`);
    }
  };

  // 7. Resend settings.
  const resendKey = (Deno.env.get("RESEND_API_KEY") ?? "").trim();
  const fromEmail = (Deno.env.get("FROM_EMAIL") ?? "").trim();
  const replyToEmail = (Deno.env.get("REPLY_TO_EMAIL") ?? "").trim();
  const siteUrl = ((Deno.env.get("SITE_URL") ?? "").trim() || DEFAULT_SITE_URL).replace(/\/+$/, "");
  if (!resendKey || !fromEmail) {
    console.error("[send-order-email] RESEND_API_KEY or FROM_EMAIL is missing in Edge Function secrets.");
    await releaseClaim();
    return respond(500, { error: "Email service is not configured" });
  }

  // 8. Items for the email.
  const { data: itemRows, error: itemsError } = await db
    .from("order_items")
    .select("product_title, size, quantity, unit_price, line_total")
    .eq("order_id", record.id);
  if (itemsError) {
    console.error(`[send-order-email] Could not load items for ${record.order_code}: ${itemsError.message}`);
    await releaseClaim();
    return respond(500, { error: "Could not load order items" });
  }
  const items = (itemRows ?? []) as OrderItemRow[];

  // 9. Compose + send with Resend.
  const lang: HoldLang = record.language === "es" ? "es" : "en";
  // The webhook sends the row as it is now and as it was before, so the cancel
  // email can say that a meetup hold was released.
  const wasOnHold = Boolean(oldRecord.hold_active) || oldRecord.status === "meetup_hold";
  const { subject, html } = buildEmail(record, items, eventKey, lang, siteUrl, wasOnHold);
  if (!subject) {
    await releaseClaim();
    return respond(200, { skipped: "no email for this event", event_key: eventKey });
  }

  let resendResponse: Response;
  try {
    resendResponse = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [email],
        ...(replyToEmail ? { reply_to: replyToEmail } : {}),
        subject,
        html,
      }),
    });
  } catch (err) {
    console.error(`[send-order-email] Resend request failed for ${record.order_code} (${eventKey}):`, err);
    await releaseClaim();
    return respond(500, { error: "Could not reach Resend" });
  }

  if (!resendResponse.ok) {
    const detail = await resendResponse.text().catch(() => "");
    console.error(
      `[send-order-email] Resend rejected ${record.order_code} (${eventKey}): HTTP ${resendResponse.status} ${detail.slice(0, 500)}`,
    );
    await releaseClaim();
    return respond(500, { error: "Resend rejected the email" });
  }

  const sent = (await resendResponse.json().catch(() => ({}))) as { id?: string };
  const { error: updateError } = await db
    .from("order_email_logs")
    .update({ status: "sent", sent_at: new Date().toISOString() })
    .eq("order_id", record.id)
    .eq("event_key", eventKey);
  if (updateError) {
    // The email is already out; only log the bookkeeping problem.
    console.error(`[send-order-email] Sent ${record.order_code} (${eventKey}) but could not mark the log row: ${updateError.message}`);
  }

  return respond(200, { sent: true, event_key: eventKey, resend_id: sent.id ?? null });
});
