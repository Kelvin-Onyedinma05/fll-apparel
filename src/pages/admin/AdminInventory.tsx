import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Product, ProductVariantView } from "../../data";
import { fetchAdminCatalog } from "../../lib/catalog";
import { moneyUSD } from "../../lib/format";
import { supabase } from "../../lib/supabase";
import { ProductEditor } from "./ProductEditor";

type StockFilter = "all" | "low" | "out";
type Toast = { kind: "ok" | "error"; text: string } | null;

function avail(variant: ProductVariantView): number {
  return Math.max(0, variant.stock - variant.held);
}

/** Out of stock = 0 sellable units. Low stock = 3 or fewer sellable units. */
function stockState(product: Product): StockFilter {
  const sellable = (product.variants ?? []).reduce((sum, variant) => sum + avail(variant), 0);
  if (sellable === 0) return "out";
  return sellable <= 3 ? "low" : "all";
}

export function AdminInventory() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState<StockFilter>("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<Toast>(null);
  const [editor, setEditor] = useState<{ open: boolean; product: Product | null }>({ open: false, product: null });
  const toastTimer = useRef<number | null>(null);
  const requestId = useRef(0);

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  const showToast = useCallback((next: NonNullable<Toast>) => {
    setToast(next);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  const load = useCallback(async (silent = false) => {
    const id = ++requestId.current;
    if (!silent) setLoading(true);
    try {
      const list = await fetchAdminCatalog();
      if (id !== requestId.current) return;
      setProducts(list);
      setLoadError(null);
    } catch (err) {
      if (id !== requestId.current) return;
      setLoadError(err instanceof Error ? err.message : String(err));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const categories = useMemo(() => {
    const list: string[] = [];
    for (const product of products) {
      if (product.category && !list.includes(product.category)) list.push(product.category);
    }
    return list;
  }, [products]);

  const nextSortOrder = useMemo(
    () => products.reduce((max, product) => Math.max(max, product.sortOrder ?? 0), 0) + 1,
    [products],
  );

  const patchVariant = (productId: string, variantId: string, stock: number) => {
    setProducts((prev) =>
      prev.map((product) =>
        product.id === productId
          ? {
              ...product,
              variants: (product.variants ?? []).map((variant) =>
                variant.id === variantId ? { ...variant, stock } : variant,
              ),
            }
          : product,
      ),
    );
  };

  const adjustStock = async (product: Product, variant: ProductVariantView, next: number) => {
    const db = supabase;
    if (!db || busy) return;
    const stock = Math.max(0, Math.floor(Number(next) || 0));
    if (stock < variant.held) {
      showToast({
        kind: "error",
        text: `${product.name} · ${variant.size}: stock cannot go below ${variant.held} held for a meetup.`,
      });
      return;
    }
    if (stock === variant.stock) return;
    setBusy(variant.id);
    const { error } = await db.from("product_variants").update({ stock }).eq("id", variant.id);
    setBusy(null);
    if (error) {
      showToast({ kind: "error", text: `${product.name} · ${variant.size}: ${error.message}` });
      await load(true);
      return;
    }
    patchVariant(product.id, variant.id, stock);
  };

  const commitDraft = (product: Product, variant: ProductVariantView) => {
    const raw = drafts[variant.id];
    if (raw === undefined) return;
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[variant.id];
      return next;
    });
    const parsed = Math.max(0, Math.floor(Number(raw.replace(/\D/g, "")) || 0));
    if (parsed !== variant.stock) void adjustStock(product, variant, parsed);
  };

  const toggleActive = async (product: Product) => {
    const db = supabase;
    if (!db || busy) return;
    const next = !product.isActive;
    setBusy(`active-${product.id}`);
    const { error } = await db
      .from("products")
      .update({ is_active: next, updated_at: new Date().toISOString() })
      .eq("id", product.id);
    setBusy(null);
    if (error) {
      showToast({ kind: "error", text: `${product.name}: ${error.message}` });
      return;
    }
    setProducts((prev) => prev.map((item) => (item.id === product.id ? { ...item, isActive: next } : item)));
    showToast({ kind: "ok", text: `${product.name}: ${next ? "shown in store" : "hidden from store"}` });
  };

  const stockCounts = useMemo(() => {
    const counts = { all: products.length, low: 0, out: 0 };
    for (const product of products) {
      const state = stockState(product);
      if (state === "low") counts.low += 1;
      if (state === "out") counts.out += 1;
    }
    return counts;
  }, [products]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((product) => {
      if (categoryFilter !== "all" && product.category !== categoryFilter) return false;
      if (stockFilter !== "all" && stockState(product) !== stockFilter) return false;
      if (!q) return true;
      return [product.name, product.brand, product.color, product.category, product.id].some((text) =>
        (text ?? "").toLowerCase().includes(q),
      );
    });
  }, [products, categoryFilter, stockFilter, query]);

  return (
    <section className="adm-page">
      <div className="adm-page-head">
        <div>
          <span className="eyebrow">Inventory</span>
          <h1 className="adm-title">Inventory</h1>
        </div>
        <button type="button" className="adm-primary sm" onClick={() => setEditor({ open: true, product: null })}>
          + Add Product
        </button>
      </div>

      <div className="adm-search-row">
        <input
          type="search"
          className="adm-input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search products"
          aria-label="Search products"
        />
        <button type="button" className="adm-btn" onClick={() => void load(true)} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      <div className="adm-pills" role="group" aria-label="Filter by category">
        <button
          type="button"
          className={`adm-pill${categoryFilter === "all" ? " active" : ""}`}
          aria-pressed={categoryFilter === "all"}
          onClick={() => setCategoryFilter("all")}
        >
          All categories
        </button>
        {categories.map((category) => (
          <button
            key={category}
            type="button"
            className={`adm-pill${categoryFilter === category ? " active" : ""}`}
            aria-pressed={categoryFilter === category}
            onClick={() => setCategoryFilter(category)}
          >
            {category}
          </button>
        ))}
      </div>

      <div className="adm-pills" role="group" aria-label="Filter by stock">
        {(
          [
            { key: "all", label: "All stock" },
            { key: "low", label: "Low Stock" },
            { key: "out", label: "Out of Stock" },
          ] as { key: StockFilter; label: string }[]
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            className={`adm-pill sub${stockFilter === item.key ? " active" : ""}`}
            aria-pressed={stockFilter === item.key}
            onClick={() => setStockFilter(item.key)}
          >
            {item.label}
            <span className="adm-pill-count">{stockCounts[item.key]}</span>
          </button>
        ))}
      </div>

      {loading && products.length === 0 && (
        <div className="adm-empty" aria-busy="true">
          Loading inventory…
        </div>
      )}

      {loadError && (
        <div className="adm-empty error" role="alert">
          <p>Could not load inventory: {loadError}</p>
          <button type="button" className="adm-btn" onClick={() => void load()}>
            Try again
          </button>
        </div>
      )}

      {!loading && !loadError && visible.length === 0 && (
        <div className="adm-empty">{products.length === 0 ? "No products yet." : "No products match this filter."}</div>
      )}

      <div className="adm-prods">
        {visible.map((product) => {
          const variants = product.variants ?? [];
          const totalStock = variants.reduce((sum, variant) => sum + variant.stock, 0);
          const totalSellable = variants.reduce((sum, variant) => sum + avail(variant), 0);
          const totalHeld = variants.reduce((sum, variant) => sum + variant.held, 0);
          return (
            <article className={`adm-prod${product.isActive ? "" : " is-hidden"}`} key={product.id}>
              <div className="adm-prod-top">
                <img className="adm-prod-thumb" src={product.image} alt="" loading="lazy" />
                <div className="adm-prod-info">
                  <h3 className="adm-prod-name">{product.name}</h3>
                  <div className="adm-prod-sub">
                    {product.category}
                    {product.brand ? ` · ${product.brand}` : ""}
                    {product.color ? ` · ${product.color}` : ""}
                  </div>
                  <div className="adm-prod-price mono">{moneyUSD(product.price)}</div>
                </div>
                <label className="adm-switch" title={product.isActive ? "Visible in store" : "Hidden from store"}>
                  <input
                    type="checkbox"
                    checked={Boolean(product.isActive)}
                    disabled={busy === `active-${product.id}`}
                    onChange={() => void toggleActive(product)}
                    aria-label={`${product.isActive ? "Hide" : "Show"} ${product.name} in store`}
                  />
                  <span className="adm-switch-track">
                    <span className="adm-switch-knob" />
                  </span>
                  <span className="adm-switch-label">{product.isActive ? "Live" : "Hidden"}</span>
                </label>
              </div>

              <div className="adm-prod-stats">
                <span>
                  <b className="mono">{totalStock}</b> in stock
                </span>
                <span>
                  <b className="mono">{totalSellable}</b> sellable
                </span>
                {totalHeld > 0 && (
                  <span className="adm-held">
                    <b className="mono">{totalHeld}</b> held
                  </span>
                )}
              </div>

              <div className="adm-variants">
                {variants.length === 0 && <p className="adm-note">No sizes yet. Use Edit to add sizes.</p>}
                {variants.map((variant) => {
                  const isBusy = busy === variant.id;
                  return (
                    <div className="adm-variant" key={variant.id}>
                      <span className="adm-variant-size">{variant.size}</span>
                      <div className="adm-stepper">
                        <button
                          type="button"
                          disabled={isBusy || variant.stock <= variant.held}
                          title={variant.stock <= variant.held ? "Held units cannot be removed" : "Remove one"}
                          onClick={() => void adjustStock(product, variant, variant.stock - 1)}
                          aria-label={`${product.name} ${variant.size}: remove one`}
                        >
                          −1
                        </button>
                        <input
                          inputMode="numeric"
                          aria-label={`${product.name} ${variant.size} stock`}
                          value={drafts[variant.id] ?? String(variant.stock)}
                          onChange={(event) =>
                            setDrafts((prev) => ({ ...prev, [variant.id]: event.target.value.replace(/\D/g, "") }))
                          }
                          onBlur={() => commitDraft(product, variant)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") (event.target as HTMLInputElement).blur();
                          }}
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void adjustStock(product, variant, variant.stock + 1)}
                          aria-label={`${product.name} ${variant.size}: add one`}
                        >
                          +1
                        </button>
                      </div>
                      {variant.held > 0 && <span className="adm-variant-held">{variant.held} held</span>}
                    </div>
                  );
                })}
              </div>

              <div className="adm-prod-actions">
                <button type="button" className="adm-btn" onClick={() => setEditor({ open: true, product })}>
                  Edit
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {editor.open && (
        <ProductEditor
          product={editor.product}
          categories={categories}
          nextSortOrder={nextSortOrder}
          onClose={() => setEditor({ open: false, product: null })}
          onSaved={(message) => {
            setEditor({ open: false, product: null });
            showToast({ kind: "ok", text: message });
            void load(true);
          }}
        />
      )}

      {toast && (
        <div className={`adm-toast ${toast.kind}`} role="status" aria-live="polite">
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}
    </section>
  );
}
