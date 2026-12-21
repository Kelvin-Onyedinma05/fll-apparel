import { useEffect, type ReactNode } from "react";
import { Outlet, Route, Routes, useLocation } from "react-router-dom";
import { Nav } from "./components/Nav";
import { Footer } from "./components/Footer";
import { StoreStateView } from "./components/StoreStateView";
import { Catalog } from "./pages/Catalog";
import { Category } from "./pages/Category";
import { Drops } from "./pages/Drops";
import { ProductDetail } from "./pages/ProductDetail";
import { Checkout } from "./pages/Checkout";
import { Tracking } from "./pages/Tracking";
import { AdminApp } from "./pages/admin/AdminApp";
import { useStore } from "./store";

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    // A hash link (for example the menu drawer's category jump) scrolls to that block.
    // The CSS scroll-margin-top keeps the sticky header clear of the target.
    if (hash) {
      const id = hash.slice(1);
      const frame = requestAnimationFrame(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      return () => cancelAnimationFrame(frame);
    }
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname, hash]);
  return null;
}

/** Buyer pages need the live catalog. Show a skeleton or a clear error state until it loads. */
function BuyerGate({ children }: { children: ReactNode }) {
  const { status, error, reload } = useStore();
  if (status === "ready") return <>{children}</>;
  return <StoreStateView status={status} error={error} onRetry={reload} />;
}

function StorefrontLayout() {
  const { pathname } = useLocation();
  const noHero = ["/shop", "/drops", "/checkout", "/tracking"];
  const isHome =
    pathname === "/" ||
    (!noHero.includes(pathname) &&
      !pathname.startsWith("/piece/") &&
      !pathname.startsWith("/category/"));

  return (
    <div className="app">
      <ScrollToTop />
      <Nav />
      <main className={`page${isHome ? " page-home" : ""}`}>
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<StorefrontLayout />}>
        <Route
          path="/"
          element={
            <BuyerGate>
              <Catalog />
            </BuyerGate>
          }
        />
        <Route
          path="/shop"
          element={
            <BuyerGate>
              <Catalog showHero={false} />
            </BuyerGate>
          }
        />
        <Route
          path="/category/:slug"
          element={
            <BuyerGate>
              <Category />
            </BuyerGate>
          }
        />
        <Route
          path="/drops"
          element={
            <BuyerGate>
              <Drops />
            </BuyerGate>
          }
        />
        <Route
          path="/piece/:id"
          element={
            <BuyerGate>
              <ProductDetail />
            </BuyerGate>
          }
        />
        <Route
          path="/checkout"
          element={
            <BuyerGate>
              <Checkout />
            </BuyerGate>
          }
        />
        <Route path="/tracking" element={<Tracking />} />
        <Route
          path="*"
          element={
            <BuyerGate>
              <Catalog />
            </BuyerGate>
          }
        />
      </Route>
      <Route path="/admin/*" element={<AdminApp />} />
    </Routes>
  );
}
