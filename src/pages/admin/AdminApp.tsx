import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Logo } from "../../components/Logo";
import { isSupabaseConfigured, missingSupabaseVars, supabase } from "../../lib/supabase";
import { AdminInventory } from "./AdminInventory";
import { AdminOrders } from "./AdminOrders";

type Phase = "checking" | "signed_out" | "ready" | "config";

const FORBIDDEN_MESSAGE = "This account is not authorized to access the admin dashboard.";

function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="admin-app">
      <div className="adm-gate">
        <Link to="/" className="adm-gate-brand" aria-label="FLL Apparel — store">
          <Logo className="adm-logo" />
        </Link>
        {children}
      </div>
    </div>
  );
}

function AdminLogin({
  notice,
  onAuthed,
}: {
  notice: string | null;
  onAuthed: (email: string | null) => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(notice);

  useEffect(() => {
    if (notice) setError(notice);
  }, [notice]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const db = supabase;
    if (!db || busy) return;
    setError(null);
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setBusy(true);
    const { data, error: signInError } = await db.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (signInError || !data.session) {
      setBusy(false);
      setError(signInError?.message ?? "Could not sign in.");
      return;
    }
    // Public sign-ups are disabled. Only accounts in admin_users may enter.
    const { data: isAdmin, error: adminError } = await db.rpc("is_admin");
    if (adminError || isAdmin !== true) {
      await db.auth.signOut();
      setBusy(false);
      setError(FORBIDDEN_MESSAGE);
      return;
    }
    setBusy(false);
    onAuthed(data.session.user.email ?? null);
  };

  return (
    <AdminShell>
      <form className="adm-login" onSubmit={handleSubmit} noValidate>
        <span className="eyebrow">Seller dashboard</span>
        <h1 className="adm-login-title">Sign in</h1>
        <p className="adm-login-sub">Admin accounts only. There is no public sign-up.</p>

        <div className="adm-field">
          <label htmlFor="adm-email">Email</label>
          <input
            id="adm-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="username"
            placeholder="you@email.com"
            required
          />
        </div>
        <div className="adm-field">
          <label htmlFor="adm-password">Password</label>
          <input
            id="adm-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            placeholder="••••••••"
            required
          />
        </div>

        {error && (
          <p className="adm-error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="adm-primary" disabled={busy}>
          {busy ? "Signing in…" : "Sign in →"}
        </button>
        <Link to="/" className="adm-back-link">
          ← Back to the store
        </Link>
      </form>
    </AdminShell>
  );
}

function AdminLayout({ email, onSignOut }: { email: string | null; onSignOut: () => void }) {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname]);

  return (
    <div className="admin-app">
      <header className="adm-top">
        <div className="adm-top-inner">
          <Link to="/admin/orders" className="adm-brand" aria-label="Seller dashboard">
            <Logo className="adm-logo" />
            <span className="adm-brand-tag">Seller dashboard</span>
          </Link>
          <div className="adm-top-actions">
            <Link to="/" className="adm-ghost">
              View store <span aria-hidden="true">↗</span>
            </Link>
            <button type="button" className="adm-signout" onClick={onSignOut}>
              Sign out
            </button>
          </div>
        </div>
        <nav className="adm-tabs" aria-label="Dashboard">
          <NavLink to="/admin/orders" className={({ isActive }) => `adm-tab${isActive ? " active" : ""}`}>
            Orders
          </NavLink>
          <NavLink to="/admin/inventory" className={({ isActive }) => `adm-tab${isActive ? " active" : ""}`}>
            Inventory
          </NavLink>
          {email && <span className="adm-email-chip" title={`Signed in as ${email}`}>{email}</span>}
        </nav>
      </header>

      <main className="adm-main">
        <Routes>
          <Route index element={<Navigate to="/admin/orders" replace />} />
          <Route path="orders" element={<AdminOrders />} />
          <Route path="inventory" element={<AdminInventory />} />
          <Route path="*" element={<Navigate to="/admin/orders" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export function AdminApp() {
  const [phase, setPhase] = useState<Phase>(() => (isSupabaseConfigured ? "checking" : "config"));
  const [notice, setNotice] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);

  const checkSession = useCallback(async () => {
    const db = supabase;
    if (!db) {
      setPhase("config");
      return;
    }
    setPhase("checking");
    const { data } = await db.auth.getSession();
    if (!data.session) {
      setPhase("signed_out");
      return;
    }
    const { data: isAdmin, error } = await db.rpc("is_admin");
    if (error || isAdmin !== true) {
      await db.auth.signOut();
      setNotice(FORBIDDEN_MESSAGE);
      setPhase("signed_out");
      return;
    }
    setEmail(data.session.user.email ?? null);
    setPhase("ready");
  }, []);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  useEffect(() => {
    const db = supabase;
    if (!db) return;
    const { data } = db.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        setEmail(null);
        setPhase((prev) => (prev === "config" ? prev : "signed_out"));
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const handleSignOut = async () => {
    const db = supabase;
    if (db) await db.auth.signOut();
    setEmail(null);
    setNotice(null);
    setPhase("signed_out");
  };

  if (phase === "config") {
    return (
      <AdminShell>
        <div className="adm-login" role="alert">
          <span className="eyebrow">Seller dashboard</span>
          <h1 className="adm-login-title">Setup needed</h1>
          <p className="adm-login-sub">
            The dashboard is not connected to its database yet. Add these environment variables, then reload:
          </p>
          <ul className="adm-missing mono">
            {missingSupabaseVars.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
          <Link to="/" className="adm-back-link">
            ← Back to the store
          </Link>
        </div>
      </AdminShell>
    );
  }

  if (phase === "checking") {
    return (
      <AdminShell>
        <div className="adm-login" aria-busy="true">
          <span className="eyebrow">Seller dashboard</span>
          <p className="adm-login-sub">Checking your session…</p>
        </div>
      </AdminShell>
    );
  }

  if (phase === "signed_out") {
    return (
      <AdminLogin
        notice={notice}
        onAuthed={(nextEmail) => {
          setNotice(null);
          setEmail(nextEmail);
          setPhase("ready");
        }}
      />
    );
  }

  return <AdminLayout email={email} onSignOut={handleSignOut} />;
}
