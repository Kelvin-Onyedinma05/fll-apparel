import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Only the public URL and the anon (publishable) key are read here.
// Never put a service_role / secret key in frontend code.
const url = (import.meta.env.VITE_SUPABASE_URL ?? "").trim();
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? "").trim();

export const isSupabaseConfigured = Boolean(url && anonKey);

/** Null when the env vars are missing. Callers must show a config error state, not fake data. */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    })
  : null;

export const missingSupabaseVars: string[] = [
  ...(url ? [] : ["VITE_SUPABASE_URL"]),
  ...(anonKey ? [] : ["VITE_SUPABASE_ANON_KEY"]),
];
