import { Link } from "react-router-dom";
import { sizeShort, sizesFor } from "../data";
import { compareAtOf } from "../lib/sale";
import { useStore } from "../store";

export function Drops() {
  const { stock, totalUnits, unitsFor, money, t, products } = useStore();
  const fromPrice = products.length ? Math.min(...products.map((product) => product.price)) : 0;

  const steps = [
    { n: "01", title: t("drops.step1Title"), body: t("drops.step1Body") },
    { n: "02", title: t("drops.step2Title"), body: t("drops.step2Body") },
    { n: "03", title: t("drops.step3Title"), body: t("drops.step3Body") },
  ];

  return (
    <div className="container">
      <div className="drops">
      <header className="drops-head">
        <span className="drops-kicker">{t("drops.kicker")}</span>
        <h1 className="drops-title">
          {t("drops.title")}
          <span className="accent">.</span>
        </h1>
        <p className="drops-lede">{t("drops.lede")}</p>

        <div className="drops-stats">
          <div>
            <span className="drops-stat-num mono">{String(products.length).padStart(2, "0")}</span>
            <span className="drops-stat-label">{t("drops.stat.pieces")}</span>
          </div>
          <div>
            <span className="drops-stat-num mono">{String(totalUnits).padStart(2, "0")}</span>
            <span className="drops-stat-label">{t("drops.stat.units")}</span>
          </div>
          <div>
            <span className="drops-stat-num mono">{money(fromPrice)}</span>
            <span className="drops-stat-label">{t("drops.stat.price")}</span>
          </div>
        </div>

        <div className="drops-actions">
          <Link to="/shop" className="drops-cta">
            {t("drops.shopAll")} <span aria-hidden="true">→</span>
          </Link>
        </div>
      </header>

      <section className="drops-pieces">
        <div className="section-head">
          <h2 className="section-title">{t("drops.inDrop")}</h2>
          <span className="section-note">{t("drops.liveNote")}</span>
        </div>

        <ul className="drops-rows">
          {products.map((product, index) => (
            <li
              key={product.id}
              className="drops-row"
              style={{ "--accent": product.accent } as React.CSSProperties}
            >
              <Link to={`/piece/${product.id}`} className="drops-row-media" tabIndex={-1}>
                <img src={product.image} alt={product.name} loading="lazy" />
              </Link>

              <div className="drops-row-body">
                <div className="drops-row-top">
                  <span className="drops-row-index mono">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <h3>
                    <Link to={`/piece/${product.id}`}>{product.name}</Link>
                  </h3>
                  {compareAtOf(product) != null && (
                    <span className="price-was drops-row-was">{money(compareAtOf(product) as number)}</span>
                  )}
                  <span className="drops-row-price mono">{money(product.price)}</span>
                </div>
                <p className="drops-row-color">{product.color}</p>
              </div>

              <div className="drops-row-sizes">
                {sizesFor(product).map((size) => {
                  const count = stock[product.id]?.[size] ?? 0;
                  return (
                    <span key={size} className={`drops-size${count === 0 ? " out" : ""}`}>
                      <b title={size}>{sizeShort(size)}</b>
                      <i>{count === 0 ? "—" : count}</i>
                    </span>
                  );
                })}
              </div>

              <Link to={`/piece/${product.id}`} className="drops-row-cta">
                {unitsFor(product.id) > 0 ? t("drops.view") : t("product.soldOut")}
                <span aria-hidden="true"> →</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="drops-how">
        <h2 className="section-title">{t("drops.how")}</h2>
        <ol className="drops-steps">
          {steps.map((step) => (
            <li key={step.n}>
              <span className="mono">{step.n}</span>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </li>
          ))}
        </ol>
      </section>
      </div>
    </div>
  );
}
