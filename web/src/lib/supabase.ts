"use client";
/**
 * Browser Supabase client. Sign-in is Google, Microsoft (Supabase "azure") or an email link; there are no passwords.
 * PKCE flow: every sign-in returns to /auth/callback with a one-time code, which that page alone exchanges
 * (detectSessionInUrl is off so no other page consumes it). The engine verifies the access token itself.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { AuthMethod } from "./auth-flow";
import { authSessionStorage } from "./auth-session-storage";

let client: SupabaseClient | null = null;

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Supabase is not configured: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.");
  return { url, key };
}

export function supabase(): SupabaseClient {
  if (client) return client;
  const { url, key } = config();
  client = createClient(url, key, { auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: false,
    ...(typeof window !== "undefined" ? { storage: authSessionStorage(window.localStorage) } : {}),
  } });
  return client;
}

/** The current access token, refreshed by supabase-js when it is close to expiry. Null when signed out. */
export async function accessToken(): Promise<string | null> {
  const { data } = await supabase().auth.getSession();
  return data.session?.access_token ?? null;
}

let settings: Promise<Record<string, boolean> | null> | null = null;

/**
 * Whether a sign-in method is switched on in Supabase (public GET /auth/v1/settings, read once per page load).
 * Lets the page say "not switched on yet" instead of sending people to a raw error from the auth server.
 * Unknown keeps the established email option available and hides unverified social options.
 */
export async function methodEnabled(method: AuthMethod): Promise<boolean> {
  // Local design previews only: the local auth service has no Google/Microsoft keys, so show every button anyway.
  if (process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_AUTH_PREVIEW_ALL === "1") return true;
  settings ??= (async () => {
    try {
      const { url, key } = config();
      const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key }, credentials: "omit", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(4000) });
      if (!res.ok) return null;
      const body = z.object({ external: z.record(z.string(), z.boolean()) }).safeParse(await res.json());
      return body.success ? body.data.external : null;
    } catch {
      return null;
    }
  })();
  const external = await settings;
  return external ? external[method] === true : method === "email";
}
