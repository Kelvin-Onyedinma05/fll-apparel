import { missingSupabaseVars } from "../lib/supabase";
import { useStore, type CatalogStatus } from "../store";

/**
 * Shown on buyer pages while the live catalog loads, or when the backend is
 * missing / unreachable. Never falls back to fake stock.
 */
export function StoreStateView({ status, error, onRetry }: { status: CatalogStatus; error: string | null; onRetry: () => void }) {
  const { t } = useStore();

  if (status === "loading") {
    return (
      <div className="container store-state" aria-busy="true" aria-live="polite">
        <span className="sr-only">{t("store.loading")}</span>
        <div className="skel-head">
          <span className="skel skel-title" />
          <span className="skel skel-pill" />
        </div>
        <div className="skel-grid">
          {Array.from({ length: 8 }).map((_, index) => (
            <div className="skel-card" key={index}>
              <span className="skel skel-img" />
              <span className="skel skel-line" />
              <span className="skel skel-line short" />
              <span className="skel skel-pills" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const isConfig = status === "config";

  return (
    <div className="container store-state">
      <div className="store-state-card" role={isConfig ? "status" : "alert"}>
        <span className="eyebrow">FLL APPAREL</span>
        <h1 className="store-state-title">
          {isConfig ? t("store.configTitle") : t("store.errorTitle")}
        </h1>
        <p className="store-state-body">{isConfig ? t("store.configBody") : t("store.errorBody")}</p>
        {isConfig ? (
          <ul className="store-state-list mono">
            {missingSupabaseVars.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        ) : (
          <>
            {error && <p className="store-state-error mono">{error}</p>}
            <button type="button" className="confirm store-state-btn" onClick={onRetry}>
              {t("store.retry")}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
