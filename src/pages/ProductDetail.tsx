import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { STORE_CONFIG, categorySlug, sizesFor, type Size } from "../data";
import { FALLBACK_IMAGE } from "../lib/catalog";
import { compareAtOf } from "../lib/sale";
import { useStore } from "../store";

const APPAREL_CATEGORIES = ["Long Sleeves", "Sets", "Hoodies", "Jerseys"];

export function ProductDetail() {
  const { id } = useParams<{ id: string }>();
  const [params] = useSearchParams();
  const { stock, unitsFor, addToBag, bag, money, lang, t, products } = useStore();
  const [openAcc, setOpenAcc] = useState<string>("ship");
  const [view, setView] = useState<"front" | "back">("front");

  const product = products.find((item) => item.id === id);
  const sizes = product ? sizesFor(product) : [];

  const fromQuery = params.get("size");
  const querySize =
    product && sizes.includes(fromQuery as Size) && (stock[product.id]?.[fromQuery as Size] ?? 0) > 0
      ? (fromQuery as Size)
      : null;
  const firstAvailable = product
    ? (querySize ?? sizes.find((size) => (stock[product.id]?.[size] ?? 0) > 0) ?? null)
    : null;

  const [selected, setSelected] = useState<Size | null>(firstAvailable);

  useEffect(() => {
    setSelected(firstAvailable);
    setView("front");
    // Reset only when the piece changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!product) {
    return (
      <div className="container" style={{ padding: "80px 28px" }}>
        <p>{t("catalog.empty")}</p>
        <Link to="/shop" className="ghost-btn" style={{ marginTop: 16 }}>
          {t("detail.back")}
        </Link>
      </div>
    );
  }

  const hasBack = Boolean(product.backImage);
  const shownImage = view === "back" && product.backImage ? product.backImage : product.image || FALLBACK_IMAGE;
  const total = unitsFor(product.id);
  const inBag = selected
    ? bag.some((line) => line.productId === product.id && line.size === selected)
    : false;
  const alreadyInBag = bag.some((line) => line.productId === product.id);

  const compareAt = compareAtOf(product);
  const isApparel = (APPAREL_CATEGORIES as string[]).includes(product.category);
  const footwearNote = lang === "es" ? STORE_CONFIG.footwearNoteEs : STORE_CONFIG.footwearNote;

  const accordions = [
    { key: "ship", title: t("detail.shipTitle"), body: t("detail.shipBody") },
    { key: "delivery", title: t("detail.deliveryTitle"), body: t("detail.deliveryBody") },
    { key: "meetup", title: t("detail.meetupTitle"), body: t("detail.meetupBody") },
    ...(product.category === "Footwear"
      ? [{ key: "size", title: t("detail.sizeTitle"), body: footwearNote }]
      : isApparel
        ? [{ key: "fit", title: t("detail.fitTitle"), body: t("detail.fitBody") }]
        : []),
  ];

  const imageAlt = hasBack
    ? `${product.name} — ${view === "back" ? t("detail.viewBack") : t("detail.viewFront")}`
    : product.name;

  return (
    <div className="container">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/shop">{t("detail.back")}</Link>
        <span>/</span>
        <span>{product.name}</span>
      </nav>

      <div className="detail">
        <div className="detail-media">
          <div className="detail-frame" style={{ "--accent": product.accent } as React.CSSProperties}>
            <img className="detail-img" src={shownImage} alt={imageAlt} />
            <span className="detail-tag">
              {t(`category.${product.category}`)} ·{" "}
              {total > 0 ? t("product.units", { n: total }) : t("product.soldOut")}
            </span>
            <span className="detail-color">
              <i aria-hidden="true" />
              {product.color}
            </span>
            {hasBack && (
              <div className="view-toggle" role="group" aria-label={t("detail.viewLabel")}>
                <button
                  type="button"
                  className={view === "front" ? "active" : ""}
                  aria-pressed={view === "front"}
                  onClick={() => setView("front")}
                >
                  {t("detail.viewFront")}
                </button>
                <button
                  type="button"
                  className={view === "back" ? "active" : ""}
                  aria-pressed={view === "back"}
                  onClick={() => setView("back")}
                >
                  {t("detail.viewBack")}
                </button>
              </div>
            )}
          </div>
          <div className="detail-badges">
            <span className="detail-badge">{t("hero.trust2")}</span>
            <span className="detail-badge">{t("hero.trust3")}</span>
          </div>
        </div>

        <div className="detail-info">
          <span className="detail-kicker">
            {product.brand} · {t(`category.${product.category}`)}
          </span>
          <h1 className="detail-title">{product.name}</h1>

          <div className="detail-price-row">
            <span className="detail-price">{money(product.price)}</span>
            {compareAt != null && (
              <>
                <span className="detail-price-was">{money(compareAt)}</span>
                <span className="sale-badge">{t("sale.badge")}</span>
              </>
            )}
            <span className={`detail-stock-note${total === 0 ? " out" : ""}`}>
              {total > 0 ? t("product.units", { n: total }) : t("product.soldOut")}
            </span>
          </div>

          <p className="detail-desc">{product.tagline[lang]}</p>

          {(product.note || product.category === "Footwear") && (
            <div className="detail-note">
              <span className="detail-note-label">{t("detail.noteLabel")}</span>
              <div className="detail-note-lines">
                {product.note && <span>{product.note}</span>}
                {product.category === "Footwear" && <span>{footwearNote}</span>}
              </div>
            </div>
          )}

          <div className="size-picker">
            <div className="size-picker-head">
              <h2 className="matrix-title">{t("detail.selectSize")}</h2>
              <span className="matrix-note">{t("detail.matrixNote")}</span>
            </div>
            <div className="size-options" role="group" aria-label={t("detail.selectSize")}>
              {sizes.map((size) => {
                const count = stock[product.id]?.[size] ?? 0;
                const sold = count === 0;
                const low = count === 1;
                return (
                  <button
                    key={size}
                    type="button"
                    disabled={sold}
                    className={`size-option${selected === size ? " active" : ""}${
                      sold ? " sold" : ""
                    }${low ? " low" : ""}`}
                    onClick={() => setSelected(size)}
                    aria-pressed={selected === size}
                  >
                    <span className="size-opt-label">{size}</span>
                    <span className="size-opt-meta">
                      {sold
                        ? t("product.soldOut")
                        : count === 1
                          ? t("detail.onlyOne")
                          : t("detail.units", { n: count })}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            className="cta-add"
            disabled={!selected || (stock[product.id]?.[selected] ?? 0) === 0}
            onClick={() => {
              if (!selected) return;
              addToBag(product.id, selected, 1);
            }}
          >
            {selected
              ? `${t("detail.add")} — ${t("detail.size")} ${selected}`
              : t("product.chooseSize")}
            <span aria-hidden="true">→</span>
          </button>
          <p className="detail-notes">{t("detail.notes")}</p>
          {(inBag || alreadyInBag) && (
            <p className="added-note">
              {t("detail.added")} · <Link to="/checkout">{t("detail.viewOrder")} →</Link>
            </p>
          )}

          <div className="accordion">
            {accordions.map((item) => (
              <div
                key={item.key}
                className={`acc-item${openAcc === item.key ? " open" : ""}`}
              >
                <button
                  type="button"
                  className="acc-head"
                  aria-expanded={openAcc === item.key}
                  onClick={() => setOpenAcc(openAcc === item.key ? "" : item.key)}
                >
                  {item.title}
                  <span className="plus" aria-hidden="true">
                    +
                  </span>
                </button>
                <div className="acc-body">
                  <div>
                    <p>{item.body}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <section className="detail-more">
        <Link to={`/category/${categorySlug(product.category)}`} className="drops-cta">
          {t("home.seeAll")} <span aria-hidden="true">→</span>
        </Link>
      </section>
    </div>
  );
}
