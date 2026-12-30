import { useEffect, useMemo, useRef, useState } from "react";
import { SIZES, type Product } from "../../data";
import { sortSizes } from "../../lib/catalog";
import { supabase } from "../../lib/supabase";

type Db = NonNullable<typeof supabase>;

type VariantDraft = {
  key: string;
  id?: string;
  size: string;
  stock: number;
  held: number;
  removed?: boolean;
  isNew?: boolean;
};

function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 6);
}

export function ProductEditor({
  product,
  categories,
  nextSortOrder,
  onClose,
  onSaved,
}: {
  product: Product | null;
  categories: string[];
  nextSortOrder: number;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const isNew = !product;
  const draftId = useMemo(() => product?.id ?? `product-${randomSuffix()}`, [product]);

  const [title, setTitle] = useState(product?.name ?? "");
  const [titleEs, setTitleEs] = useState(product?.titleEs ?? "");
  const [category, setCategory] = useState(product?.category ?? "");
  const [brand, setBrand] = useState(product?.brand ?? "");
  const [color, setColor] = useState(product?.color ?? "");
  const [price, setPrice] = useState(product ? String(product.price) : "");
  const [description, setDescription] = useState(product?.descriptionEn ?? product?.tagline.en ?? "");
  const [descriptionEs, setDescriptionEs] = useState(product?.descriptionEs ?? "");
  const [active, setActive] = useState(product?.isActive ?? true);
  const [images, setImages] = useState<string[]>(product?.images ?? (product?.image ? [product.image] : []));
  const [variants, setVariants] = useState<VariantDraft[]>(() =>
    (product?.variants ?? []).map((variant) => ({
      key: variant.id,
      id: variant.id,
      size: variant.size,
      stock: variant.stock,
      held: variant.held,
    })),
  );
  // Saved stock values of existing sizes. Untouched sizes are not written back.
  const originalStock = useMemo(
    () => new Map((product?.variants ?? []).map((variant) => [variant.id, variant.stock])),
    [product],
  );
  // Id of a new product that was already inserted, so a retry updates it instead of inserting twice.
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [customSize, setCustomSize] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  const liveVariants = variants.filter((variant) => !variant.removed);
  const existingSizes = liveVariants.map((variant) => variant.size.toLowerCase());
  const suggestions = sortSizes(SIZES.filter((size) => !existingSizes.includes(size.toLowerCase())));

  const addSize = (raw: string) => {
    const size = raw.trim();
    if (!size) return;
    if (existingSizes.includes(size.toLowerCase())) {
      setError(`Size "${size}" is already in this product.`);
      return;
    }
    setError(null);
    setVariants((prev) => [
      ...prev,
      { key: `new-${size}-${randomSuffix()}`, size, stock: 0, held: 0, isNew: true },
    ]);
  };

  const removeVariant = (key: string) => {
    const target = variants.find((variant) => variant.key === key);
    if (!target) return;
    if (target.held > 0) {
      setError(`${target.size} has ${target.held} held for a meetup. Release the hold before removing this size.`);
      return;
    }
    if (target.id) {
      if (!window.confirm(`Remove size ${target.size} when you save?`)) return;
      setVariants((prev) => prev.map((variant) => (variant.key === key ? { ...variant, removed: true } : variant)));
    } else {
      setVariants((prev) => prev.filter((variant) => variant.key !== key));
    }
  };

  const uploadFiles = async (files: FileList | null) => {
    const db = supabase;
    if (!db || !files || files.length === 0) return;
    setError(null);
    setUploading(true);
    const added: string[] = [];
    try {
      for (const file of Array.from(files)) {
        if (!file.type.startsWith("image/")) {
          setError(`"${file.name}" is not an image.`);
          continue;
        }
        if (file.size > 8 * 1024 * 1024) {
          setError(`"${file.name}" is larger than 8 MB.`);
          continue;
        }
        const safeName = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/^-+|-+$/g, "") || "photo.jpg";
        const path = `${draftId}/${Date.now()}-${randomSuffix()}-${safeName}`;
        const { error: uploadError } = await db.storage.from("product-images").upload(path, file, {
          cacheControl: "31536000",
          upsert: false,
          contentType: file.type,
        });
        if (uploadError) {
          setError(`Upload failed for "${file.name}": ${uploadError.message}`);
          continue;
        }
        const { data } = db.storage.from("product-images").getPublicUrl(path);
        if (data.publicUrl) added.push(data.publicUrl);
      }
      if (added.length > 0) setImages((prev) => [...prev, ...added]);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const makeCover = (index: number) => {
    setImages((prev) => {
      if (index <= 0) return prev;
      const next = [...prev];
      const [picked] = next.splice(index, 1);
      return [picked, ...next];
    });
  };

  const handleSave = async () => {
    const db = supabase;
    if (!db || saving) return;
    setError(null);

    if (!title.trim()) {
      setError("Title is required.");
      return;
    }
    if (!category.trim()) {
      setError("Category is required. Pick one or type a new one.");
      return;
    }
    const priceNum = Number(price);
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      setError("Enter a valid price.");
      return;
    }
    const sizes = liveVariants.map((variant) => variant.size.trim().toLowerCase());
    if (new Set(sizes).size !== sizes.length) {
      setError("Each size can only appear once.");
      return;
    }

    const row = {
      title: title.trim(),
      title_es: titleEs.trim(),
      category: category.trim(),
      brand: brand.trim(),
      color: color.trim(),
      description: description.trim(),
      description_es: descriptionEs.trim(),
      price: Math.round(priceNum * 100) / 100,
      images,
      is_active: active,
    };

    setSaving(true);
    try {
      let productId = product?.id ?? createdId;

      if (!productId) {
        const { error: insertError } = await db
          .from("products")
          .insert({ id: draftId, ...row, sort_order: nextSortOrder });
        if (insertError) throw new Error(insertError.message);
        setCreatedId(draftId);
        productId = draftId;
      } else {
        const { error: updateError } = await db
          .from("products")
          .update({ ...row, updated_at: new Date().toISOString() })
          .eq("id", productId);
        if (updateError) throw new Error(updateError.message);
      }

      for (const variant of variants) {
        if (variant.removed && variant.id) {
          const { error: deleteError } = await db.from("product_variants").delete().eq("id", variant.id);
          if (deleteError) throw new Error(deleteError.message);
          continue;
        }
        if (variant.removed) continue;
        const stock = Math.max(0, Math.floor(Number(variant.stock) || 0));
        if (stock < variant.held) {
          throw new Error(`${variant.size}: stock cannot be lower than ${variant.held} held.`);
        }
        if (variant.id) {
          // Only write sizes the admin changed. This avoids overwriting a fresh stock change.
          if (originalStock.get(variant.id) === stock) continue;
          const { error: variantError } = await db
            .from("product_variants")
            .update({ stock })
            .eq("id", variant.id);
          if (variantError) throw new Error(variantError.message);
        } else {
          const { error: variantError } = await db.from("product_variants").insert({
            product_id: productId,
            size: variant.size.trim(),
            stock,
            held_qty: 0,
          });
          if (variantError) throw new Error(variantError.message);
        }
      }

      onSaved(isNew ? `"${row.title}" was added.` : `"${row.title}" was saved.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const db: Db | null = supabase;
    if (!db || !product || saving) return;
    setError(null);
    setSaving(true);
    try {
      // Never hard-delete a piece that appears in an order.
      const { data: used, error: countError } = await db
        .from("order_items")
        .select("id")
        .eq("product_id", product.id)
        .limit(1);
      if (countError) throw new Error(countError.message);
      if ((used ?? []).length > 0) {
        throw new Error("This product is in past orders. Use the Hide switch instead of deleting it.");
      }
      if (!window.confirm(`Delete "${product.name}" and all of its sizes? This cannot be undone.`)) {
        setSaving(false);
        return;
      }
      const { error: variantError } = await db.from("product_variants").delete().eq("product_id", product.id);
      if (variantError) throw new Error(variantError.message);
      const { error: productError } = await db.from("products").delete().eq("id", product.id);
      if (productError) throw new Error(productError.message);
      onSaved(`"${product.name}" was deleted.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  };

  return (
    <div className="adm-modal-backdrop" onClick={onClose}>
      <div
        className="adm-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={isNew ? "Add product" : `Edit ${product?.name}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="adm-sheet-grab" aria-hidden="true" />
        <header className="adm-sheet-head">
          <div>
            <span className="eyebrow">{isNew ? "New piece" : "Edit piece"}</span>
            <h2 className="adm-sheet-title">{isNew ? "Add Product" : product?.name}</h2>
          </div>
          <button type="button" className="adm-sheet-close" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>

        <div className="adm-sheet-body">
          <div className="adm-form-grid">
            <label className="adm-field span-2">
              <span>Title</span>
              <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Chrome Hearts Floral Sleeve LS" />
            </label>
            <label className="adm-field span-2">
              <span>Title (Español)</span>
              <input value={titleEs} onChange={(event) => setTitleEs(event.target.value)} placeholder="Título en español" />
            </label>

            <label className="adm-field">
              <span>Category</span>
              <input
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                list="adm-categories"
                placeholder="Long Sleeves"
              />
              <datalist id="adm-categories">
                {categories.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </label>
            <label className="adm-field">
              <span>Brand</span>
              <input value={brand} onChange={(event) => setBrand(event.target.value)} placeholder="Chrome Hearts" />
            </label>
            <label className="adm-field">
              <span>Color</span>
              <input value={color} onChange={(event) => setColor(event.target.value)} placeholder="Black / White" />
            </label>
            <label className="adm-field">
              <span>Price (USD)</span>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                placeholder="70"
              />
            </label>

            <label className="adm-field span-2">
              <span>Description (English)</span>
              <textarea
                rows={3}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Short description shown on the product page."
              />
            </label>
            <label className="adm-field span-2">
              <span>Description (Español)</span>
              <textarea
                rows={3}
                value={descriptionEs}
                onChange={(event) => setDescriptionEs(event.target.value)}
                placeholder="Descripción en español."
              />
            </label>
          </div>

          <div className="adm-toggle-row">
            <label className="adm-switch">
              <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} />
              <span className="adm-switch-track">
                <span className="adm-switch-knob" />
              </span>
              <span className="adm-switch-label">{active ? "Live in store" : "Hidden from store"}</span>
            </label>
          </div>

          <section className="adm-section">
            <div className="adm-section-head">
              <h3>Photos</h3>
              <span className="adm-section-note">The first photo is the cover.</span>
            </div>
            <div className="adm-photos">
              {images.map((src, index) => (
                <div className={`adm-photo${index === 0 ? " cover" : ""}`} key={`${src}-${index}`}>
                  <img src={src} alt="" />
                  {index === 0 && <span className="adm-photo-tag">Cover</span>}
                  <div className="adm-photo-actions">
                    {index > 0 && (
                      <button type="button" onClick={() => makeCover(index)} title="Make cover">
                        Cover
                      </button>
                    )}
                    <button
                      type="button"
                      className="danger"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== index))}
                      title="Remove photo"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
              <button
                type="button"
                className="adm-photo-add"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
              >
                <span aria-hidden="true">+</span>
                {uploading ? "Uploading…" : "Add photos"}
              </button>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(event) => void uploadFiles(event.target.files)}
            />
          </section>

          <section className="adm-section">
            <div className="adm-section-head">
              <h3>Sizes & stock</h3>
              <span className="adm-section-note">Held units cannot be removed.</span>
            </div>

            <div className="adm-variants edit">
              {liveVariants.length === 0 && <p className="adm-note">No sizes yet. Add at least one below.</p>}
              {liveVariants.map((variant) => (
                <div className="adm-variant" key={variant.key}>
                  <span className="adm-variant-size">{variant.size}</span>
                  {variant.id ? (
                    <span className="adm-variant-static">Stock</span>
                  ) : (
                    <span className="adm-variant-static">New</span>
                  )}
                  <div className="adm-stepper">
                    <button
                      type="button"
                      disabled={variant.stock <= variant.held}
                      onClick={() =>
                        setVariants((prev) =>
                          prev.map((item) =>
                            item.key === variant.key ? { ...item, stock: Math.max(item.held, item.stock - 1) } : item,
                          ),
                        )
                      }
                      aria-label={`Remove one ${variant.size}`}
                    >
                      −1
                    </button>
                    <input
                      inputMode="numeric"
                      aria-label={`Stock for ${variant.size}`}
                      value={String(variant.stock)}
                      onChange={(event) => {
                        const next = Math.max(0, Math.floor(Number(event.target.value.replace(/\D/g, "")) || 0));
                        setVariants((prev) =>
                          prev.map((item) => (item.key === variant.key ? { ...item, stock: next } : item)),
                        );
                      }}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setVariants((prev) =>
                          prev.map((item) => (item.key === variant.key ? { ...item, stock: item.stock + 1 } : item)),
                        )
                      }
                      aria-label={`Add one ${variant.size}`}
                    >
                      +1
                    </button>
                  </div>
                  {variant.held > 0 && <span className="adm-variant-held">{variant.held} held</span>}
                  <button
                    type="button"
                    className="adm-variant-remove"
                    onClick={() => removeVariant(variant.key)}
                    disabled={variant.held > 0}
                    title={variant.held > 0 ? "Release the hold first" : "Remove size"}
                    aria-label={`Remove size ${variant.size}`}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>

            <div className="adm-size-add">
              {suggestions.length > 0 && (
                <div className="adm-size-chips">
                  {suggestions.map((size) => (
                    <button key={size} type="button" className="adm-size-chip" onClick={() => addSize(size)}>
                      + {size}
                    </button>
                  ))}
                </div>
              )}
              <div className="adm-size-custom">
                <input
                  value={customSize}
                  onChange={(event) => setCustomSize(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addSize(customSize);
                      setCustomSize("");
                    }
                  }}
                  placeholder="Custom size (e.g. XXL)"
                  aria-label="Custom size"
                />
                <button
                  type="button"
                  className="adm-btn"
                  onClick={() => {
                    addSize(customSize);
                    setCustomSize("");
                  }}
                >
                  Add size
                </button>
              </div>
            </div>
          </section>

          {error && (
            <p className="adm-error" role="alert">
              {error}
            </p>
          )}
        </div>

        <footer className="adm-sheet-foot">
          {!isNew && (
            <button type="button" className="adm-danger ghost" onClick={() => void handleDelete()} disabled={saving}>
              Delete product
            </button>
          )}
          <div className="adm-sheet-foot-main">
            <button type="button" className="adm-btn" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="button" className="adm-primary" onClick={() => void handleSave()} disabled={saving || uploading}>
              {saving ? "Saving…" : isNew ? "Add product" : "Save changes"}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
