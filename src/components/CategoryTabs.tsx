import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { categorySlug } from "../data";
import { useStore } from "../store";

type Props = {
  /** Tab for the current page. "all" = Shop All. Leave empty on the home page. */
  active?: string;
};

type Glide = { left: number; width: number };

/**
 * Category pills. Each pill opens that category's page (or Shop All).
 * A single pill-shaped marker glides behind the active pill on every screen size.
 */
export function CategoryTabs({ active }: Props) {
  const { t, activeCategories } = useStore();
  const navRef = useRef<HTMLElement | null>(null);
  const activeRef = useRef<HTMLAnchorElement | null>(null);
  const [glide, setGlide] = useState<Glide | null>(null);

  const measure = useCallback(() => {
    const nav = navRef.current;
    const el = activeRef.current;
    if (!nav || !el) {
      setGlide(null);
      return;
    }
    // offsetLeft is measured from the scrolling row itself, so the marker stays
    // behind the pill while the row scrolls.
    setGlide((prev) =>
      prev && prev.left === el.offsetLeft && prev.width === el.offsetWidth
        ? prev
        : { left: el.offsetLeft, width: el.offsetWidth },
    );
  }, []);

  // Scroll the row so the active pill sits in the middle of the visible part.
  const centerActive = useCallback((behavior: ScrollBehavior) => {
    const nav = navRef.current;
    const el = activeRef.current;
    if (!nav || !el || nav.scrollWidth <= nav.clientWidth + 1) return;
    const target = el.offsetLeft - (nav.clientWidth - el.offsetWidth) / 2;
    nav.scrollTo({ left: Math.max(0, target), behavior });
  }, []);

  useLayoutEffect(() => {
    measure();
    if (active) centerActive("smooth");
  }, [active, measure, centerActive, t]);

  useEffect(() => {
    const nav = navRef.current;
    const el = activeRef.current;
    if (!nav) return;
    // A resize or a late font load changes the row width, so keep the active pill centred.
    const refresh = () => {
      measure();
      if (active) centerActive("auto");
    };
    const observer = new ResizeObserver(refresh);
    observer.observe(nav);
    if (el) observer.observe(el);
    window.addEventListener("resize", refresh);
    document.fonts?.ready.then(refresh).catch(() => undefined);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", refresh);
    };
  }, [measure, centerActive, active, t]);

  const tabs: { key: string; to: string; label: string; active: boolean }[] = [
    {
      key: "all",
      to: "/shop",
      label: t("filter.allProducts"),
      active: active === "all",
    },
    ...activeCategories.map((category) => ({
      key: category,
      to: `/category/${categorySlug(category)}`,
      label: t(`category.${category}`),
      active: active === category,
    })),
  ];

  return (
    <nav
      ref={navRef}
      className={`cat-tabs${active ? " has-active" : ""}`}
      aria-label={t("catalog.filters")}
    >
      {glide && (
        <span
          className="cat-tab-glide"
          aria-hidden="true"
          style={{ width: `${glide.width}px`, transform: `translateX(${glide.left}px)` }}
        />
      )}
      {tabs.map((tab) => {
        const isActive = tab.active;
        return (
          <Link
            key={tab.key}
            ref={isActive ? activeRef : undefined}
            to={tab.to}
            className={`cat-tab${isActive ? " active" : ""}`}
            aria-current={isActive ? "page" : undefined}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
