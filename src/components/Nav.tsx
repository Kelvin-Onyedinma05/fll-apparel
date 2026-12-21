import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { CartDrawer } from "./CartDrawer";
import { Logo } from "./Logo";
import { useStore } from "../store";
import { INSTAGRAM, PHONE, PHONE_DISPLAY, categorySlug } from "../data";
import type { Lang } from "../i18n";

function Chevron() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="M2.5 4.5L6 8l3.5-3.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Nav() {
  const { lang, setLang, t, cartCount, activeCategories, categoryCounts, resolveCategory, status } =
    useStore();
  const [open, setOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [catsOpen, setCatsOpen] = useState(false);
  const [drawerCatsOpen, setDrawerCatsOpen] = useState(false);
  const catRef = useRef<HTMLDivElement | null>(null);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  // The transparent hero nav only applies when the hero is really on screen (live catalog ready).
  const onHero = pathname === "/" && !scrolled && status === "ready";
  const categoryMatch = pathname.match(/^\/category\/([^/]+)\/?$/);
  const currentCategory = categoryMatch ? resolveCategory(categoryMatch[1] ?? "") : null;

  useEffect(() => {
    setOpen(false);
    setCatsOpen(false);
  }, [pathname]);

  // On a category page the drawer's category list starts open.
  useEffect(() => {
    if (open && currentCategory) setDrawerCatsOpen(true);
  }, [open, currentCategory]);

  useEffect(() => {
    if (!open) setDrawerCatsOpen(false);
  }, [open]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Desktop categories dropdown: close on outside click or Escape.
  useEffect(() => {
    if (!catsOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (catRef.current && !catRef.current.contains(event.target as Node)) setCatsOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCatsOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [catsOpen]);

  // Close the drawer and open that category's page.
  const goToCategory = (category: string) => {
    setOpen(false);
    setCatsOpen(false);
    navigate(`/category/${categorySlug(category)}`);
  };

  return (
    <>
      <header className={`nav${onHero ? " nav-on-hero" : ""}${scrolled ? " is-scrolled" : ""}`}>
        <div className="nav-inner">
          <Link to="/" className="brand" aria-label="FLL Apparel — home">
            <Logo className="brand-logo" />
            <span className="brand-sub">
              {t("brand.tagline")} · {t("nav.spanish")}
            </span>
          </Link>

          <nav className="nav-links" aria-label="Main">
            <NavLink
              to="/drops"
              className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
            >
              {t("nav.drops")}
            </NavLink>
            <NavLink to="/shop" className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}>
              {t("nav.shopAll")}
            </NavLink>
            <div className="nav-cat" ref={catRef}>
              <button
                type="button"
                className={`nav-link nav-cat-btn${currentCategory ? " active" : ""}${
                  catsOpen ? " open" : ""
                }`}
                aria-expanded={catsOpen}
                aria-haspopup="true"
                aria-controls="nav-cat-menu"
                onClick={() => setCatsOpen((value) => !value)}
              >
                {t("nav.categories")}
                <span className="nav-cat-chev">
                  <Chevron />
                </span>
              </button>
              <div
                id="nav-cat-menu"
                className={`cat-menu${catsOpen ? " open" : ""}`}
                aria-hidden={!catsOpen}
              >
                <div className="cat-menu-label">{t("nav.categories")}</div>
                {activeCategories.map((category) => (
                  <Link
                    key={category}
                    to={`/category/${categorySlug(category)}`}
                    className={`cat-menu-link${currentCategory === category ? " active" : ""}`}
                    tabIndex={catsOpen ? 0 : -1}
                    onClick={() => setCatsOpen(false)}
                  >
                    {t(`category.${category}`)}
                    <span>{categoryCounts[category]}</span>
                  </Link>
                ))}
              </div>
            </div>
          </nav>

          <div className="nav-actions">
            <div className="lang-toggle" role="group" aria-label="Language">
              {(["en", "es"] as Lang[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  className={`lang-btn${lang === code ? " active" : ""}`}
                  aria-pressed={lang === code}
                  onClick={() => setLang(code)}
                >
                  {code.toUpperCase()}
                </button>
              ))}
            </div>
            <button type="button" className="bag-btn" onClick={() => setCartOpen(true)}>
              {t("nav.bag")}
              <span className="bag-count">{cartCount}</span>
            </button>
            <button
              type="button"
              className={`menu-btn${open ? " open" : ""}`}
              aria-label={open ? t("nav.close") : t("nav.menu")}
              aria-expanded={open}
              aria-controls="mobile-menu"
              onClick={() => setOpen((value) => !value)}
            >
              <span aria-hidden="true" />
              <span aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <div
        className={`drawer-backdrop${open ? " open" : ""}`}
        onClick={() => setOpen(false)}
      />

      <div
        id="mobile-menu"
        className={`drawer${open ? " open" : ""}`}
        aria-hidden={!open}
      >
        <div className="drawer-head">
          <span className="drawer-eyebrow">{t("nav.menu")}</span>
          <button
            type="button"
            className="drawer-close"
            aria-label={t("nav.close")}
            onClick={() => setOpen(false)}
          >
            <span aria-hidden="true" />
            <span aria-hidden="true" />
          </button>
        </div>

        <nav className="drawer-links" aria-label="Mobile">
          <Link
            to="/"
            className="drawer-link"
            onClick={() => {
              setOpen(false);
              if (pathname === "/") window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            {t("nav.home")}
            <span aria-hidden="true">↗</span>
          </Link>
          <NavLink to="/shop" className="drawer-link" onClick={() => setOpen(false)}>
            {t("nav.shopAll")}
            <span aria-hidden="true">↗</span>
          </NavLink>
          <NavLink to="/tracking" className="drawer-link" onClick={() => setOpen(false)}>
            {t("nav.track")}
            <span aria-hidden="true">↗</span>
          </NavLink>

          <button
            type="button"
            className={`drawer-link drawer-cat-toggle${drawerCatsOpen ? " open" : ""}${
              currentCategory ? " current" : ""
            }`}
            aria-expanded={drawerCatsOpen}
            aria-controls="drawer-cats"
            onClick={() => setDrawerCatsOpen((value) => !value)}
          >
            {t("nav.categories")}
            <span className="drawer-chev">
              <Chevron />
            </span>
          </button>
          <div
            id="drawer-cats"
            className={`drawer-sub${drawerCatsOpen ? " open" : ""}`}
          >
            <div className="drawer-sub-inner">
              {activeCategories.map((category) => (
                <button
                  key={category}
                  type="button"
                  className={`drawer-sub-link${currentCategory === category ? " active" : ""}`}
                  tabIndex={drawerCatsOpen ? 0 : -1}
                  onClick={() => goToCategory(category)}
                >
                  {t(`category.${category}`)}
                  <span className="mono">{categoryCounts[category]}</span>
                </button>
              ))}
            </div>
          </div>

          <a className="drawer-link" href={`sms:${PHONE.replace(/[^\d+]/g, "")}`} onClick={() => setOpen(false)}>
            {t("footer.contact")}
            <span aria-hidden="true">↗</span>
          </a>
        </nav>

        <div className="drawer-foot">
          <div className="lang-toggle" role="group" aria-label="Language">
            {(["en", "es"] as Lang[]).map((code) => (
              <button
                key={code}
                type="button"
                className={`lang-btn${lang === code ? " active" : ""}`}
                aria-pressed={lang === code}
                onClick={() => setLang(code)}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>
          <a className="drawer-contact mono" href={`sms:${PHONE.replace(/[^\d+]/g, "")}`}>
            {PHONE_DISPLAY}
          </a>
          <a className="drawer-contact mono" href={`https://instagram.com/${INSTAGRAM.replace("@", "")}`}>
            {INSTAGRAM}
          </a>
        </div>
      </div>

      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} />
    </>
  );
}
