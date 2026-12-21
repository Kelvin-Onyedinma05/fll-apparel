import { Link, Navigate, useParams } from "react-router-dom";
import { useStore } from "../store";
import { ProductCard } from "../components/ProductCard";
import { CategoryTabs } from "../components/CategoryTabs";
import { SearchBox } from "../components/SearchBox";

/** One page per category: /category/long-sleeves, /category/sets, ... (live categories). */
export function Category() {
  const { slug } = useParams<{ slug: string }>();
  const { t, products, resolveCategory } = useStore();

  const category = resolveCategory(slug ?? "");
  if (!category) return <Navigate to="/shop" replace />;

  const name = t(`category.${category}`);
  const items = products.filter((product) => product.category === category);

  return (
    <section className="catalog catalog-page container cat-page">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/">{t("nav.home")}</Link>
        <span>/</span>
        <span>{name}</span>
      </nav>

      <header className="cat-page-head">
        <div className="cat-page-bar">
          <h1 className="cat-page-title">{name}</h1>
          <SearchBox />
        </div>
        <CategoryTabs active={category} />
      </header>

      <div className="grid-products">
        {items.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>

      <div className="cat-page-foot">
        <Link to="/shop" className="drops-cta">
          {t("drops.shopAll")} <span aria-hidden="true">→</span>
        </Link>
      </div>
    </section>
  );
}
