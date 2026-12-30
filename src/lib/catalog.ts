import { supabase } from "./supabase";
import { FOOTWEAR_SIZES, type Product, type Size } from "../data";

export const FALLBACK_IMAGE = "/products/white-orange-hollywood.jpg";

export type ProductRow = {
  id: string;
  title: string;
  title_es: string | null;
  category: string;
  brand: string | null;
  color: string | null;
  description: string | null;
  description_es: string | null;
  price: number | string;
  compare_at_price: number | string | null;
  images: string[] | null;
  is_active: boolean;
  sort_order: number | null;
};

export type VariantRow = {
  id: string;
  product_id: string;
  size: string;
  stock: number;
  held_qty: number;
};

/** Buyer-available units. Units held for a meetup are never for sale. */
export function availableOf(variant: Pick<VariantRow, "stock" | "held_qty">): number {
  return Math.max(0, (variant.stock ?? 0) - (variant.held_qty ?? 0));
}

const KNOWN_ORDER = ["S", "M", "L", "XL", "XXL", "One Size", ...FOOTWEAR_SIZES] as string[];

export function sortSizes(sizes: string[]): string[] {
  return [...sizes].sort((a, b) => {
    const ai = KNOWN_ORDER.indexOf(a);
    const bi = KNOWN_ORDER.indexOf(b);
    if (ai !== -1 || bi !== -1) return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
    return a.localeCompare(b);
  });
}

// Colored parts win over neutral ones, so "White / Orange" gets the orange accent.
const COLOR_ACCENTS: [RegExp, string][] = [
  [/red/i, "#DC2626"],
  [/pink|magenta/i, "#DB2777"],
  [/orange/i, "#FF5A1F"],
  [/lime|green/i, "#65A30D"],
  [/purple|violet/i, "#7C3AED"],
  [/sky|light blue|aqua/i, "#0EA5E9"],
  [/royal|navy/i, "#1D4ED8"],
  [/blue/i, "#0284C7"],
  [/grey|gray|silver/i, "#52525B"],
  [/cream|beige|tan/i, "#A16207"],
  [/brown/i, "#B45309"],
  [/white|black/i, "#18181B"],
];

const PALETTE = ["#18181B", "#DC2626", "#0284C7", "#FF5A1F", "#52525B", "#DB2777", "#65A30D", "#B45309"];

/** The database has no accent column, so pick a stable accent from the color name. */
export function accentFor(color: string, seed = ""): string {
  for (const [pattern, hex] of COLOR_ACCENTS) {
    if (pattern.test(color)) return hex;
  }
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

export function categorySlugOf(category: string): string {
  return category
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

type VariantMap = Map<string, VariantRow[]>;

function groupVariants(rows: VariantRow[]): VariantMap {
  const map: VariantMap = new Map();
  for (const row of rows) {
    const list = map.get(row.product_id) ?? [];
    list.push(row);
    map.set(row.product_id, list);
  }
  return map;
}

function toProduct(row: ProductRow, variants: VariantRow[]): Product {
  const images = (row.images ?? []).filter((src) => typeof src === "string" && src.trim().length > 0);
  const initial: Partial<Record<Size, number>> = {};
  const ordered = sortSizes(variants.map((variant) => variant.size));
  for (const size of ordered) {
    const variant = variants.find((item) => item.size === size);
    initial[size as Size] = variant ? availableOf(variant) : 0;
  }
  const color = row.color ?? "";
  return {
    id: row.id,
    name: row.title,
    color,
    brand: row.brand ?? "",
    category: row.category,
    tagline: {
      en: row.description ?? "",
      es: row.description_es || row.description || "",
    },
    image: images[0] ?? FALLBACK_IMAGE,
    backImage: images[1],
    accent: accentFor(color, row.id),
    accentSoft: "#F4F4F5",
    price: Number(row.price) || 0,
    compareAtPrice:
      row.compare_at_price == null || !Number.isFinite(Number(row.compare_at_price))
        ? null
        : Number(row.compare_at_price),
    initial,
    isActive: row.is_active,
    sortOrder: row.sort_order ?? 0,
    images,
    titleEs: row.title_es ?? "",
    descriptionEn: row.description ?? "",
    descriptionEs: row.description_es ?? "",
    variants: ordered.map((size) => {
      const variant = variants.find((item) => item.size === size);
      return {
        id: variant?.id ?? `${row.id}:${size}`,
        size,
        stock: variant?.stock ?? 0,
        held: variant?.held_qty ?? 0,
      };
    }),
  };
}

/**
 * Live buyer catalog: active products + their variants.
 * Stock is converted to buyer-available units: max(0, stock - held_qty).
 */
export async function fetchCatalog(): Promise<Product[]> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const [productsRes, variantsRes] = await Promise.all([
    supabase
      .from("products")
      .select("id,title,title_es,category,brand,color,description,description_es,price,compare_at_price,images,is_active,sort_order")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase.from("product_variants").select("id,product_id,size,stock,held_qty"),
  ]);
  if (productsRes.error) throw new Error(productsRes.error.message);
  if (variantsRes.error) throw new Error(variantsRes.error.message);

  const rows = (productsRes.data ?? []) as ProductRow[];
  const grouped = groupVariants((variantsRes.data ?? []) as VariantRow[]);
  return rows.map((row) => toProduct(row, grouped.get(row.id) ?? []));
}

/** Admin catalog: all products, including hidden ones. */
export async function fetchAdminCatalog(): Promise<Product[]> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const [productsRes, variantsRes] = await Promise.all([
    supabase.from("products").select("*").order("sort_order", { ascending: true }).order("created_at", { ascending: true }),
    supabase.from("product_variants").select("*"),
  ]);
  if (productsRes.error) throw new Error(productsRes.error.message);
  if (variantsRes.error) throw new Error(variantsRes.error.message);
  const rows = (productsRes.data ?? []) as ProductRow[];
  const grouped = groupVariants((variantsRes.data ?? []) as VariantRow[]);
  return rows.map((row) => toProduct(row, grouped.get(row.id) ?? []));
}
