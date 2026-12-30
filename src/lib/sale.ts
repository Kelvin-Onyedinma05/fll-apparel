import type { Product } from "../data";

/** Homepage sale banner text. Edit this line to change the announcement. */
export const SALE_BANNER_TEXT = "CHROME HEARTS SALE — 14% OFF THROUGH JAN 5";

/**
 * Original price to show crossed out, or null when the piece is not on sale.
 * The live `price` is the only price we charge; we never compute a discount here.
 */
export function compareAtOf(product: Pick<Product, "price" | "compareAtPrice">): number | null {
  if (product.compareAtPrice == null) return null;
  const was = Number(product.compareAtPrice);
  if (!Number.isFinite(was) || was <= Number(product.price)) return null;
  return was;
}
