import { Link, useNavigate } from "react-router-dom";
import { sizeShort, sizesFor, type Product, type Size } from "../data";
import { compareAtOf } from "../lib/sale";
import { useStore } from "../store";

function pillColumns(product: Product, sizes: Size[]) {
  if (sizes.length <= 1) return "1fr";
  if (product.category === "Footwear") return "repeat(2, minmax(0, 1fr))";
  return `repeat(${sizes.length}, minmax(0, 1fr))`;
}

export function ProductCard({ product }: { product: Product }) {
  const { stock, unitsFor, money, t } = useStore();
  const navigate = useNavigate();

  const total = unitsFor(product.id);
  const soldOut = total === 0;
  const sizes = sizesFor(product);
  const compareAt = compareAtOf(product);

  const open = (size?: Size) => {
    navigate(`/piece/${product.id}${size ? `?size=${encodeURIComponent(size)}` : ""}`);
  };

  return (
    <article
      className="card"
      style={{ "--accent": product.accent } as React.CSSProperties}
    >
      <div
        className={`card-media${compareAt != null ? " on-sale" : ""}`}
        role="button"
        tabIndex={0}
        aria-label={product.name}
        onClick={() => open()}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            open();
          }
        }}
      >
        <img className="card-img" src={product.image} alt={product.name} loading="lazy" />
        <span className={`badge-stock${soldOut ? " sold" : ""}`}>
          <span className="dot" />
          {soldOut ? t("product.soldOut") : t("product.units", { n: total })}
        </span>
        {compareAt != null && <span className="badge-sale">{t("sale.badge")}</span>}
        <span className="badge-accent">
          {t(`category.${product.category}`)}
        </span>
      </div>

      <div className="card-body">
        <div className="card-row">
          <div>
            <h3 className="card-title">
              <Link to={`/piece/${product.id}`}>{product.name}</Link>
            </h3>
            <div className="card-color">
              {product.brand} · {product.color}
            </div>
          </div>
          <span className="card-price">
            {compareAt != null && <span className="price-was">{money(compareAt)}</span>}
            <span className="price">{money(product.price)}</span>
          </span>
        </div>

        <div
          className="sizepills"
          style={{ gridTemplateColumns: pillColumns(product, sizes) }}
        >
          {sizes.map((size) => {
            const count = stock[product.id]?.[size] ?? 0;
            const pillClass = count === 0 ? " sold" : count === 1 ? " low" : "";
            return (
              <button
                key={size}
                type="button"
                className={`sizepill${pillClass}`}
                disabled={count === 0}
                aria-label={`${product.name} ${t("detail.size")} ${size} — ${
                  count === 0
                    ? t("product.soldOut")
                    : t("product.left", { n: count })
                }`}
                onClick={() => open(size)}
              >
                <span className="sp-size">{sizeShort(size)}</span>
                <span className="sp-num" aria-hidden="true">
                  {count === 0 ? "—" : count}
                </span>
                <span className="sp-count">
                  {count === 0
                    ? t("product.sold")
                    : count === 1
                      ? t("product.leftOne")
                      : t("product.left", { n: count })}
                </span>
              </button>
            );
          })}
        </div>

        <Link to={`/piece/${product.id}`} className="card-cta">
          {soldOut ? t("product.soldOut") : t("product.selectSize")}
          <span className="arrow" aria-hidden="true">
            →
          </span>
        </Link>
      </div>
    </article>
  );
}
