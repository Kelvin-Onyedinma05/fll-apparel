import { useMemo } from "react";
import { Link } from "react-router-dom";
import { categorySlug } from "../data";
import { SALE_BANNER_TEXT, compareAtOf } from "../lib/sale";
import { useStore } from "../store";
import { ProductCard } from "../components/ProductCard";
import { CategoryTabs } from "../components/CategoryTabs";
import { SearchBox } from "../components/SearchBox";

/** The home page shows a short preview of each category. The full list lives on the category page. */
const HOME_PREVIEW = 4;

export function Catalog({ showHero = true }: { showHero?: boolean }) {
  const { totalUnits, unitsFor, t, products, activeCategories } = useStore();
  const isHome = showHero;

  // Home: one preview group per live category, in catalog order.
  const groups = useMemo(
    () =>
      activeCategories.map((category) => {
        const all = products.filter((product) => product.category === category);
        return {
          category,
          total: all.length,
          items: all.slice(0, HOME_PREVIEW),
        };
      }),
    [products, activeCategories],
  );

  const shownUnits = products.reduce((sum, product) => sum + unitsFor(product.id), 0);
  const hasSale = products.some((product) => compareAtOf(product) != null);

  return (
    <>
      {showHero && (
      <section className="hero">
        <picture>
          <source media="(max-width: 760px)" srcSet="/hero-mobile.jpg" />
          <img className="hero-img" src="/hero-wide.jpg" alt={t("hero.imageAlt")} />
        </picture>
        <div className="hero-scrim" aria-hidden="true" />
        <div className="hero-inner">
          <div className="hero-top">
            <span className="hero-kicker">{t("hero.kicker")}</span>
            <span className="hero-loc mono">Fort Lauderdale, FL</span>
          </div>

          <div className="hero-content">
            <h1 className="hero-title">
              {t("hero.title1")}
              <span className="line-2">
                {t("hero.title2")}
                <span className="accent">.</span>
              </span>
            </h1>
            <p className="hero-copy">{t("hero.copy")}</p>
            <div className="hero-actions">
              <a className="hero-cta" href="#drop">
                {t("hero.viewDrops")} <span aria-hidden="true">↓</span>
              </a>
              <div className="hero-live">
                <span className="pulse" aria-hidden="true" />
                <span className="live-number mono">{String(totalUnits).padStart(2, "0")}</span>
                <span className="live-label">{t("hero.pieces")}</span>
              </div>
            </div>
            <div className="hero-trust">
              <span>{t("hero.trust2")}</span>
              <span>{t("hero.trust3")}</span>
            </div>
          </div>
        </div>
      </section>
      )}

      {isHome && hasSale && (
        <section className="sale-band" aria-label={SALE_BANNER_TEXT}>
          <div className="sale-band-inner container">
            <div className="sale-band-main">
              <span className="sale-band-kicker">
                <i aria-hidden="true" />
                {t("sale.kicker")}
              </span>
              <p className="sale-band-title">{SALE_BANNER_TEXT}</p>
            </div>
            <div className="sale-band-side">
              <p className="sale-band-note">{t("sale.note")}</p>
              <Link to="/shop" className="sale-band-cta">
                {t("sale.cta")} <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </section>
      )}

      {isHome ? (
        <section className="catalog container" id="drop">
          <div className="section-head">
            <h2 className="section-title">{t("catalog.title")}</h2>
            <span className="section-note">
              {`${String(products.length).padStart(2, "0")} / ${products.length} — ${t(
                "catalog.count",
                { n: shownUnits },
              )}`}
            </span>
          </div>

          {groups.length === 0 ? (
            <p className="catalog-empty-note">{t("store.empty")}</p>
          ) : (
          <div className="cat-groups">
            {groups.map(({ category, total, items }) => {
              const name = t(`category.${category}`);
              return (
                <section key={category} className="cat-group" aria-label={name}>
                  <div className="cat-group-head">
                    <h3 className="cat-group-title">{name}</h3>
                    <span className="cat-group-count">
                      {total === 1
                        ? t("catalog.groupCountOne")
                        : t("catalog.groupCount", { n: total })}
                    </span>
                  </div>
                  <div className="grid-products">
                    {items.map((product) => (
                      <ProductCard key={product.id} product={product} />
                    ))}
                  </div>
                  <Link
                    to={`/category/${categorySlug(category)}`}
                    className="view-all"
                    aria-label={t("home.viewAllAria", { category: name })}
                  >
                    {t("home.viewAll")}
                    <span className="view-all-count">· {total}</span>
                    <span className="arrow" aria-hidden="true">
                      →
                    </span>
                  </Link>
                </section>
              );
            })}
          </div>
          )}

          <div className="home-more">
            <div className="home-more-copy">
              <h3 className="home-more-title">{t("home.moreTitle")}</h3>
              <p>{t("home.moreBody", { n: products.length })}</p>
            </div>
            <Link to="/shop" className="drops-cta">
              {t("home.seeAll")} <span aria-hidden="true">→</span>
            </Link>
          </div>
        </section>
      ) : (
        <section className="catalog catalog-page container cat-page">
          <header className="cat-page-head">
            <div className="cat-page-bar">
              <h1 className="cat-page-title">{t("nav.shopAll")}</h1>
              <SearchBox />
            </div>
            <CategoryTabs active="all" />
          </header>

          {products.length === 0 ? (
            <p className="catalog-empty-note">{t("store.empty")}</p>
          ) : (
            <div className="grid-products">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </section>
      )}
    </>
  );
}
