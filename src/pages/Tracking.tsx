import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { PHONE, PHONE_DISPLAY } from "../data";
import { copyText, normalizePhone } from "../lib/clipboard";
import { formatDateTime, normalizeOrderCode } from "../lib/format";
import { toNumber, type LookupOrderResult, type OrderStatus } from "../lib/orders";
import { supabase } from "../lib/supabase";
import { useStore } from "../store";

type Step = { key: string; label: string; state: "done" | "current" | "todo" };

export function Tracking() {
  const { t, money, lang } = useStore();
  const [params] = useSearchParams();
  const codeFromUrl = normalizeOrderCode(params.get("code") ?? "");
  const [code, setCode] = useState(codeFromUrl);
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [result, setResult] = useState<LookupOrderResult | null>(null);
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<number | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);

  // Pre-fill when the buyer arrives from the confirmation screen (/tracking?code=FLL-XXXX).
  useEffect(() => {
    if (codeFromUrl) setCode(codeFromUrl);
  }, [codeFromUrl]);

  useEffect(
    () => () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (loading) return;
    setFormError(null);
    setNotFound(false);
    setLookupError(null);
    if (!code.trim() || !phone.trim()) {
      setFormError(t("tracking.required"));
      return;
    }
    if (!supabase) {
      setLookupError(t("store.configBody"));
      return;
    }
    setLoading(true);
    setResult(null);
    try {
      const { data, error } = await supabase.rpc("lookup_order", {
        p_order_code: normalizeOrderCode(code),
        p_phone: phone.trim(),
      });
      if (error) {
        setLookupError(t("tracking.error"));
      } else if (!data) {
        setNotFound(true);
      } else {
        setResult(data as LookupOrderResult);
        requestAnimationFrame(() => {
          resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      }
    } catch {
      setLookupError(t("tracking.error"));
    } finally {
      setLoading(false);
    }
  };

  let steps: Step[] = [];
  if (result) {
    const isShipping = result.fulfillment_type === "shipping";
    const labels = [
      result.status === "meetup_hold" ? t("tracking.stepHold") : t("tracking.stepPayment"),
      t("tracking.stepPaid"),
      isShipping ? t("tracking.stepShipped") : t("tracking.stepPickup"),
      t("tracking.stepCompleted"),
    ];
    const order: OrderStatus[] = ["pending_payment", "paid", isShipping ? "shipped" : "ready_for_pickup", "completed"];
    // "Meetup Hold" sits on the first step, like "Pending Payment".
    const currentIndex = result.status === "meetup_hold" ? 0 : order.indexOf(result.status);
    steps = labels.map((label, index) => ({
      key: String(index),
      label,
      state: result.status === "completed" || index < currentIndex ? "done" : index === currentIndex ? "current" : "todo",
    }));
  }

  const fulfillmentLabel = (value: LookupOrderResult["fulfillment_type"]) =>
    value === "shipping" ? t("tracking.ship") : value === "local_delivery" ? t("tracking.delivery") : t("tracking.meetup");
  const statusLabel = (status: OrderStatus) => t(`tracking.status.${status}`);

  const copyTracking = async (value: string) => {
    await copyText(value);
    setCopied(true);
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="container tracking-page">
      <header className="tracking-head">
        <span className="eyebrow">{t("tracking.kicker")}</span>
        <h1 className="page-title">{t("tracking.title")}</h1>
        <p className="page-sub">{t("tracking.sub")}</p>
      </header>

      <form className="tracking-form" onSubmit={handleSubmit} noValidate>
        <div className={`field${formError && !code.trim() ? " invalid" : ""}`}>
          <label htmlFor="track-code">{t("tracking.orderId")}</label>
          <input
            id="track-code"
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            placeholder={t("tracking.orderIdPlaceholder")}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className="mono"
          />
        </div>
        <div className={`field${formError && !phone.trim() ? " invalid" : ""}`}>
          <label htmlFor="track-phone">{t("tracking.phone")}</label>
          <input
            id="track-phone"
            type="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder={t("tracking.phonePlaceholder")}
            autoComplete="tel"
          />
        </div>
        <button type="submit" className="confirm tracking-submit" disabled={loading}>
          {loading ? t("tracking.submitting") : `${t("tracking.submit")} →`}
        </button>
      </form>

      {formError && (
        <p className="form-error tracking-msg" role="alert">
          {formError}
        </p>
      )}
      {lookupError && (
        <p className="form-error tracking-msg" role="alert">
          {lookupError}
        </p>
      )}
      {notFound && (
        <div className="tracking-notfound" role="status">
          <span className="tracking-notfound-mark" aria-hidden="true">
            !
          </span>
          <p>{t("tracking.notFound")}</p>
        </div>
      )}

      {result && (
        <section className="tracking-result" ref={resultRef} aria-live="polite">
          <div className="track-card tracking-top">
            <div className="tracking-top-row">
              <div>
                <span className="meta-label">{t("tracking.orderId")}</span>
                <span className="tracking-code mono">{result.order_code}</span>
              </div>
              <span className={`track-badge status-${result.status}`}>{statusLabel(result.status)}</span>
            </div>
            <dl className="tracking-meta">
              <div>
                <dt>{t("tracking.placed")}</dt>
                <dd>{formatDateTime(result.created_at, lang)}</dd>
              </div>
              <div>
                <dt>{t("tracking.updated")}</dt>
                <dd>{formatDateTime(result.updated_at, lang)}</dd>
              </div>
              <div>
                <dt>{t("tracking.fulfillment")}</dt>
                <dd>{fulfillmentLabel(result.fulfillment_type)}</dd>
              </div>
              {result.paid_at && (
                <div>
                  <dt>{t("tracking.paidAt")}</dt>
                  <dd>{formatDateTime(result.paid_at, lang)}</dd>
                </div>
              )}
            </dl>
          </div>

          {result.status === "cancelled" ? (
            <div className="track-cancelled" role="status">
              <strong>{t("tracking.cancelled")}</strong>
              <p>{t("tracking.cancelledNote")}</p>
            </div>
          ) : (
            <ol className="track-steps" aria-label={t("tracking.resultTitle")}>
              {steps.map((step) => (
                <li key={step.key} className={`track-step ${step.state}`} aria-current={step.state === "current" ? "step" : undefined}>
                  <span className="track-step-dot" aria-hidden="true">
                    {step.state === "done" ? "✓" : step.state === "current" ? "●" : ""}
                  </span>
                  <span className="track-step-label">{step.label}</span>
                </li>
              ))}
            </ol>
          )}

          {result.tracking_number && (
            <div className="track-card track-tracking">
              <span className="meta-label">{t("tracking.trackingNumber")}</span>
              <div className="track-tracking-row">
                <span className="mono track-tracking-num">{result.tracking_number}</span>
                <button
                  type="button"
                  className={`copy-btn${copied ? " copied" : ""}`}
                  aria-label={t("tracking.copyAria")}
                  onClick={() => copyTracking(result.tracking_number ?? "")}
                >
                  {copied ? t("tracking.copied") : t("tracking.copy")}
                </button>
              </div>
            </div>
          )}

          <div className="track-card">
            <h2 className="panel-title">{t("tracking.items")}</h2>
            <div className="thankyou-items">
              {(result.items ?? []).map((item, index) => (
                <div className="thankyou-line" key={`${item.product_id}-${item.size}-${index}`}>
                  {item.image_url && <img src={item.image_url} alt={item.product_title} loading="lazy" />}
                  <div>
                    <div className="thankyou-name">{item.product_title}</div>
                    <div className="thankyou-meta">
                      {t("detail.size")} {item.size} × {item.quantity}
                    </div>
                  </div>
                  <div className="mono">{money(toNumber(item.line_total ?? toNumber(item.unit_price) * item.quantity))}</div>
                </div>
              ))}
            </div>

            <div className="thankyou-totals">
              <div className="total-row">
                <span>{t("checkout.subtotal")}</span>
                <span>{money(toNumber(result.subtotal))}</span>
              </div>
              <div className="total-row">
                <span>{t("checkout.shippingFee")}</span>
                <span>{toNumber(result.shipping_fee) > 0 ? money(toNumber(result.shipping_fee)) : t("checkout.free")}</span>
              </div>
              <div className="total-row">
                <span>{t("tracking.total")}</span>
                <span>{money(toNumber(result.total))}</span>
              </div>
              <div className="total-row grand due">
                <span>{t("tracking.dueNow")}</span>
                <span>{money(toNumber(result.amount_due_now))}</span>
              </div>
              {toNumber(result.balance_due) > 0 && (
                <div className="total-row track-balance">
                  <span>{t("tracking.balanceDue")}</span>
                  <span>{money(toNumber(result.balance_due))}</span>
                </div>
              )}
            </div>
          </div>

          <div className="tracking-actions">
            <button
              type="button"
              className="ghost-btn"
              onClick={() => {
                setResult(null);
                setNotFound(false);
                setLookupError(null);
                setFormError(null);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              ← {t("tracking.newSearch")}
            </button>
            <a className="ghost-btn" href={`sms:${normalizePhone(PHONE)}`}>
              {t("tracking.help")} {PHONE_DISPLAY}
            </a>
          </div>
        </section>
      )}

      {!result && (
        <p className="tracking-foot-note">
          <Link to="/shop">{t("checkout.backToDrop")} →</Link>
        </p>
      )}
    </div>
  );
}
