import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { compareAtOf } from "../lib/sale";
import { useStore } from "../store";

export function CartDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { bag, stock, setQty, removeLine, money, t, productById } = useStore();
  const navigate = useNavigate();

  useEffect(() => {
    const previous = document.body.style.overflow;
    if (open) document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const lines = bag
    .map((line) => ({ line, product: productById(line.productId) }))
    .filter((entry): entry is { line: (typeof bag)[number]; product: NonNullable<ReturnType<typeof productById>> } =>
      Boolean(entry.product),
    );

  const subtotal = lines.reduce((sum, entry) => sum + (entry.product.price ?? 0) * entry.line.qty, 0);

  if (!open) return null;

  return (
    <>
      <div className="cart-backdrop open" onClick={onClose} />
      <aside className="cart-drawer open" aria-label={t("nav.bag")}>
        <div className="cart-head">
          <h2 className="cart-title">{t("nav.bag")}</h2>
          <button type="button" className="drawer-close" aria-label={t("nav.close")} onClick={onClose}>
            <span aria-hidden="true" />
            <span aria-hidden="true" />
          </button>
        </div>

        <div className="cart-body">
          {lines.length === 0 ? (
            <div className="cart-empty">
              <p>{t("checkout.empty")}</p>
              <Link to="/shop" onClick={onClose}>
                {t("checkout.emptyCta")} →
              </Link>
            </div>
          ) : (
            <div className="cart-lines">
              {lines.map(({ line, product }) => {
                const available = stock[product.id]?.[line.size] ?? 0;
                const compareAt = compareAtOf(product);
                return (
                  <div className="cart-line" key={`${line.productId}-${line.size}`}>
                    <img className="cart-line-img" src={product.image} alt={product.name} />
                    <div className="cart-line-info">
                      <div className="cart-line-name">{product.name}</div>
                      <div className="cart-line-meta">
                        {t("detail.size")} {line.size} · {money(product.price)}
                        {compareAt != null && (
                          <span className="price-was cart-line-was"> {money(compareAt)}</span>
                        )}
                      </div>
                      <div className="cart-line-qty">
                        <button
                          type="button"
                          className="qty-btn"
                          onClick={() => setQty(line.productId, line.size, line.qty - 1)}
                          aria-label="-"
                        >
                          −
                        </button>
                        <span className="qty-num mono">{line.qty}</span>
                        <button
                          type="button"
                          className="qty-btn"
                          onClick={() => setQty(line.productId, line.size, line.qty + 1)}
                          disabled={line.qty >= available}
                          aria-label="+"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          className="remove-btn"
                          onClick={() => removeLine(line.productId, line.size)}
                        >
                          {t("checkout.remove")}
                        </button>
                      </div>
                    </div>
                    <div className="cart-line-price mono">{money(product.price * line.qty)}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {lines.length > 0 && (
          <div className="cart-foot">
            <div className="cart-total">
              <span>{t("checkout.subtotal")}</span>
              <span className="mono">{money(subtotal)}</span>
            </div>
            <button
              type="button"
              className="confirm"
              onClick={() => {
                onClose();
                navigate("/checkout");
              }}
            >
              {t("checkout.proceed")} ({lines.reduce((s, e) => s + e.line.qty, 0)})
            </button>
          </div>
        )}
      </aside>
    </>
  );
}