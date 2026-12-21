import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { categorySlug, type BagLine, type Product, type Size, type Stock } from "./data";
import { DICT, type Lang, type TKey } from "./i18n";
import { fetchCatalog } from "./lib/catalog";
import type { MeetupPaymentMode } from "./lib/orders";
import { isSupabaseConfigured } from "./lib/supabase";

// v4: the catalog and stock are live from Supabase. Only the bag and language stay local.
const STORAGE_KEY = "fll-apparel-store-v4";
const DEPOSIT_RATE = 0.4;

export type CatalogStatus = "loading" | "ready" | "error" | "config";

export type OrderFulfillment = "shipping" | "delivery" | "meetup";

export type OrderContact = {
  name: string;
  phone: string;
  email?: string;
  fulfillment: OrderFulfillment;
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  meetupArea?: string;
  meetupTime?: string;
  meetupPaymentMode?: MeetupPaymentMode;
  notes?: string;
};

type Persisted = {
  bag: BagLine[];
  lang: Lang;
};

type StoreValue = {
  status: CatalogStatus;
  error: string | null;
  reload: (silent?: boolean) => void;
  products: Product[];
  activeCategories: string[];
  categoryCounts: Record<string, number>;
  productById: (id: string) => Product | undefined;
  resolveCategory: (slug: string) => string | null;
  stock: Stock;
  bag: BagLine[];
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: TKey | `category.${string}`, vars?: Record<string, string | number>) => string;
  money: (value: number) => string;
  totalUnits: number;
  unitsFor: (productId: string) => number;
  cartCount: number;
  addToBag: (productId: string, size: Size, qty?: number) => void;
  setQty: (productId: string, size: Size, qty: number) => void;
  removeLine: (productId: string, size: Size) => void;
  clearBag: () => void;
};

const StoreContext = createContext<StoreValue | null>(null);

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Estimate only. The final totals come from the server (create_order). */
export function computeDue(fulfillment: OrderFulfillment, subtotal: number, shippingFee: number) {
  const total = roundMoney(subtotal + shippingFee);
  const dueNow = fulfillment === "delivery" ? roundMoney(total * DEPOSIT_RATE) : total;
  const balanceDue = roundMoney(total - dueNow);
  return { total, dueNow, balanceDue };
}

function buildStock(products: Product[]): Stock {
  const stock: Stock = {};
  for (const product of products) stock[product.id] = { ...product.initial };
  return stock;
}

function loadPersisted(): Persisted {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { bag: [], lang: "en" };
    const parsed = JSON.parse(raw) as Partial<Persisted>;
    const bag = Array.isArray(parsed.bag)
      ? parsed.bag
          .filter(
            (line): line is BagLine =>
              Boolean(line) &&
              typeof line.productId === "string" &&
              typeof line.size === "string" &&
              typeof line.qty === "number" &&
              line.qty > 0,
          )
          .map((line) => ({ productId: line.productId, size: line.size, qty: Math.floor(line.qty) }))
      : [];
    return { bag, lang: parsed.lang === "es" ? "es" : "en" };
  } catch {
    return { bag: [], lang: "en" };
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<CatalogStatus>(() =>
    isSupabaseConfigured ? "loading" : "config",
  );
  const [error, setError] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [persisted, setPersisted] = useState<Persisted>(() => loadPersisted());
  const requestId = useRef(0);
  const { bag, lang } = persisted;

  // silent = refresh in the background without leaving the "ready" state.
  // Used after checkout so the payment screen never unmounts.
  const reload = useCallback((silent = false) => {
    if (!isSupabaseConfigured) {
      setStatus("config");
      return;
    }
    const id = ++requestId.current;
    if (!silent) {
      setStatus("loading");
      setError(null);
    }
    fetchCatalog()
      .then((list) => {
        if (id !== requestId.current) return;
        setProducts(list);
        setStatus("ready");
        setError(null);
      })
      .catch((err: unknown) => {
        if (id !== requestId.current) return;
        const message = err instanceof Error ? err.message : String(err);
        if (silent) {
          console.warn("Catalog refresh failed.", message);
          return;
        }
        setError(message);
        setStatus("error");
      });
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const stock = useMemo(() => buildStock(products), [products]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ bag, lang } satisfies Persisted));
    } catch {
      /* storage full or blocked — keep working in memory */
    }
  }, [bag, lang]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Drop bag lines that no longer exist or no longer have enough live stock.
  useEffect(() => {
    if (status !== "ready") return;
    setPersisted((prev) => {
      let changed = false;
      const nextBag: BagLine[] = [];
      for (const line of prev.bag) {
        const product = products.find((item) => item.id === line.productId);
        const available = stock[line.productId]?.[line.size] ?? 0;
        if (!product || available <= 0) {
          changed = true;
          continue;
        }
        const qty = Math.min(line.qty, available);
        if (qty !== line.qty) changed = true;
        nextBag.push(qty === line.qty ? line : { ...line, qty });
      }
      if (!changed && nextBag.length === prev.bag.length) return prev;
      return { ...prev, bag: nextBag };
    });
  }, [status, products, stock]);

  const t = useCallback(
    (key: TKey | `category.${string}`, vars?: Record<string, string | number>) => {
      const dict = DICT[lang] as Record<string, string>;
      const fallback = DICT.en as Record<string, string>;
      let text =
        dict[key] ??
        fallback[key] ??
        (key.startsWith("category.") ? key.slice("category.".length) : key);
      if (vars) {
        for (const [name, value] of Object.entries(vars)) {
          text = text.replaceAll(`{${name}}`, String(value));
        }
      }
      return text;
    },
    [lang],
  );

  const money = useCallback(
    (value: number) =>
      lang === "es" ? `$${value.toLocaleString("es-US")}` : `$${value.toLocaleString("en-US")}`,
    [lang],
  );

  const setLang = useCallback((next: Lang) => {
    setPersisted((prev) => ({ ...prev, lang: next }));
  }, []);

  const activeCategories = useMemo(() => {
    const list: string[] = [];
    for (const product of products) {
      if (product.category && !list.includes(product.category)) list.push(product.category);
    }
    return list;
  }, [products]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const category of activeCategories) {
      counts[category] = products.filter((product) => product.category === category).length;
    }
    return counts;
  }, [products, activeCategories]);

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    for (const product of products) map.set(product.id, product);
    return map;
  }, [products]);

  const productById = useCallback((id: string) => productMap.get(id), [productMap]);

  const resolveCategory = useCallback(
    (slug: string) => {
      const clean = slug.trim().toLowerCase();
      return activeCategories.find((category) => categorySlug(category) === clean) ?? null;
    },
    [activeCategories],
  );

  const totalUnits = useMemo(
    () =>
      products.reduce(
        (sum, product) =>
          sum +
          Object.values(stock[product.id] ?? {}).reduce((sizeSum, value) => sizeSum + (value ?? 0), 0),
        0,
      ),
    [products, stock],
  );

  const unitsFor = useCallback(
    (productId: string) =>
      Object.values(stock[productId] ?? {}).reduce((sum, value) => sum + (value ?? 0), 0),
    [stock],
  );

  const cartCount = useMemo(() => bag.reduce((sum, line) => sum + line.qty, 0), [bag]);

  const addToBag = useCallback(
    (productId: string, size: Size, qty = 1) => {
      if (!Number.isFinite(qty) || qty <= 0) return;
      if (!productMap.has(productId)) return;
      setPersisted((prev) => {
        const available = stock[productId]?.[size] ?? 0;
        if (available <= 0) return prev;
        const existing = prev.bag.find((line) => line.productId === productId && line.size === size);
        if (existing) {
          const nextQty = Math.min(existing.qty + Math.floor(qty), available);
          if (nextQty === existing.qty) return prev;
          return {
            ...prev,
            bag: prev.bag.map((line) =>
              line.productId === productId && line.size === size ? { ...line, qty: nextQty } : line,
            ),
          };
        }
        const add = Math.min(Math.floor(qty), available);
        if (add <= 0) return prev;
        return { ...prev, bag: [...prev.bag, { productId, size, qty: add }] };
      });
    },
    [productMap, stock],
  );

  const setQty = useCallback(
    (productId: string, size: Size, qty: number) => {
      if (!Number.isFinite(qty)) return;
      setPersisted((prev) => {
        const available = stock[productId]?.[size] ?? 0;
        const exists = prev.bag.some((line) => line.productId === productId && line.size === size);
        if (qty <= 0 || available <= 0) {
          return {
            ...prev,
            bag: prev.bag.filter((line) => !(line.productId === productId && line.size === size)),
          };
        }
        if (!exists) return prev;
        const next = Math.min(Math.floor(qty), available);
        return {
          ...prev,
          bag: prev.bag.map((line) =>
            line.productId === productId && line.size === size ? { ...line, qty: next } : line,
          ),
        };
      });
    },
    [stock],
  );

  const removeLine = useCallback((productId: string, size: Size) => {
    setPersisted((prev) => ({
      ...prev,
      bag: prev.bag.filter((line) => !(line.productId === productId && line.size === size)),
    }));
  }, []);

  const clearBag = useCallback(() => {
    setPersisted((prev) => ({ ...prev, bag: [] }));
  }, []);

  const value: StoreValue = {
    status,
    error,
    reload,
    products,
    activeCategories,
    categoryCounts,
    productById,
    resolveCategory,
    stock,
    bag,
    lang,
    setLang,
    t,
    money,
    totalUnits,
    unitsFor,
    cartCount,
    addToBag,
    setQty,
    removeLine,
    clearBag,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext);
  if (!value) throw new Error("useStore must be used inside StoreProvider");
  return value;
}
