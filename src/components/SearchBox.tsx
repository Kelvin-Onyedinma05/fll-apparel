import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { categorySlug, type Product } from "../data";
import { compareAtOf } from "../lib/sale";
import { useStore } from "../store";

/**
 * Search icon that unrolls into an input and rolls back to an icon when closed.
 * It finds both categories and products (name, brand, color, category).
 */
export function SearchBox() {
  const { t, money, products: catalog, activeCategories } = useStore();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const q = query.trim().toLowerCase();

  const results = useMemo(() => {
    if (!q) return { categories: [] as string[], products: [] as Product[] };
    const categories = activeCategories.filter((category) => {
      const names = [category, categorySlug(category), t(`category.${category}`)];
      return names.some((name) => name.toLowerCase().includes(q));
    });
    const products = catalog
      .filter((product) =>
        [
          product.name,
          product.brand,
          product.color,
          product.category,
          t(`category.${product.category}`),
        ].some((text) => text.toLowerCase().includes(q)),
      )
      .slice(0, 8);
    return { categories, products };
  }, [q, t, catalog, activeCategories]);

  const openSearch = () => {
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 120);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const goCategory = (category: string) => {
    navigate(`/category/${categorySlug(category)}`);
    close();
  };

  const goProduct = (id: string) => {
    navigate(`/piece/${id}`);
    close();
  };

  const onEnter = () => {
    if (!q) return;
    const exactCategory = results.categories.find(
      (category) =>
        category.toLowerCase() === q ||
        categorySlug(category) === q ||
        t(`category.${category}`).toLowerCase() === q,
    );
    if (exactCategory) {
      goCategory(exactCategory);
      return;
    }
    if (results.products[0]) {
      goProduct(results.products[0].id);
      return;
    }
    if (results.categories[0]) goCategory(results.categories[0]);
  };

  const hasResults = results.categories.length > 0 || results.products.length > 0;

  return (
    <div ref={rootRef} className={`search${open ? " open" : ""}`}>
      <button
        type="button"
        className="search-toggle"
        aria-label={open ? t("search.close") : t("search.label")}
        aria-expanded={open}
        onClick={() => (open ? close() : openSearch())}
      >
        {open ? (
          <svg width="15" height="15" viewBox="0 0 15 15" fill="none" aria-hidden="true">
            <path
              d="M3 3l9 9M12 3l-9 9"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <circle cx="7" cy="7" r="4.6" stroke="currentColor" strokeWidth="1.5" />
            <path
              d="M10.6 10.6L14 14"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        )}
      </button>

      <div className="search-field">
        <input
          ref={inputRef}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          spellCheck={false}
          value={query}
          placeholder={t("search.placeholder")}
          aria-label={t("search.placeholder")}
          tabIndex={open ? 0 : -1}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              onEnter();
            }
          }}
        />
        {query && (
          <button
            type="button"
            className="search-clear"
            aria-label={t("search.clear")}
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
              <path
                d="M2 2l6 6M8 2L2 8"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        )}
      </div>

      {open && q && (
        <div className="search-panel" role="region" aria-label={t("search.label")}>
          {results.categories.length > 0 && (
            <>
              <div className="search-group-label">{t("search.categories")}</div>
              {results.categories.map((category) => (
                <button
                  key={category}
                  type="button"
                  className="search-cat"
                  onClick={() => goCategory(category)}
                >
                  {t(`category.${category}`)}
                  <span aria-hidden="true">→</span>
                </button>
              ))}
            </>
          )}
          {results.products.length > 0 && (
            <>
              <div className="search-group-label">{t("search.products")}</div>
              {results.products.map((product) => (
                <button
                  key={product.id}
                  type="button"
                  className="search-item"
                  onClick={() => goProduct(product.id)}
                >
                  <img src={product.image} alt="" loading="lazy" />
                  <span className="search-item-copy">
                    <span className="search-item-name">{product.name}</span>
                    <span className="search-item-sub">
                      {product.brand} · {product.color}
                    </span>
                  </span>
                  <span className="search-item-prices">
                    {compareAtOf(product) != null && (
                      <span className="price-was">{money(compareAtOf(product) as number)}</span>
                    )}
                    <span className="search-item-price">{money(product.price)}</span>
                  </span>
                </button>
              ))}
            </>
          )}
          {!hasResults && (
            <p className="search-empty">{t("search.noResults", { q: query.trim() })}</p>
          )}
        </div>
      )}

      {open && !q && <p className="search-hint">{t("search.hint")}</p>}
    </div>
  );
}
