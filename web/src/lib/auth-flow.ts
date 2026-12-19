/**
 * Where sign-in (Google, Microsoft or an email link) lands, keeping a plan picked on the pricing page.
 * Two products: API plans continue to the API console (/dashboard), web app plans to the web app (/app); both then
 * open their Billing page's confirmation (price, renewal, start-now consent) before Stripe Checkout.
 * Without a plan, /account sends each person to the product they have (or lets them choose when they have both).
 * Standalone (no path aliases) so `node --test test/auth-flow.test.mjs` can import it.
 */
import { z } from "zod";

export type ApiPlan = "api-basic" | "api-pro" | "api-ultra";
export type AppPlan = "app-basic" | "app-pro" | "app-ultra" | "app-unlimited";
export type PaidPlan = ApiPlan | AppPlan;
export type BillingChoice = "annual" | "monthly";

const API_PLANS: readonly string[] = ["api-basic", "api-pro", "api-ultra"];
const APP_PLANS: readonly string[] = ["app-basic", "app-pro", "app-ultra", "app-unlimited"];

export function paidPlan(value: string | null): PaidPlan | null {
  return value && (API_PLANS.includes(value) || APP_PLANS.includes(value)) ? (value as PaidPlan) : null;
}
export const isAppPlan = (p: PaidPlan | null): p is AppPlan => !!p && APP_PLANS.includes(p);
export const isApiPlan = (p: PaidPlan | null): p is ApiPlan => !!p && API_PLANS.includes(p);

/** Annual is the default (it's what the pricing page preselects). */
export function billingChoice(value: string | null): BillingChoice {
  return value === "monthly" ? "monthly" : "annual";
}

/** The signed-in areas a return path may point at. Anything else falls back to /account. */
const inArea = (path: string, area: "/dashboard" | "/app" | "/account") => path === area || path.startsWith(area + "/");

/** Keep the selected plan and billing period across signup, confirmation and login. */
export function authDestination(search: string): string {
  const query = new URLSearchParams(search);
  const base = "https://example.com";
  let destination = new URL("/account", base);
  const next = query.get("next");
  if (next?.startsWith("/")) {
    try {
      const candidate = new URL(next, base);
      if (candidate.origin === base && (inArea(candidate.pathname, "/dashboard") || inArea(candidate.pathname, "/app") || inArea(candidate.pathname, "/account"))) destination = candidate;
    } catch { /* Invalid URLs fall back to /account. */ }
  }
  const plan = paidPlan(query.get("plan")) ?? paidPlan(destination.searchParams.get("plan"));
  const billing = billingChoice(query.get("billing") ?? destination.searchParams.get("billing"));
  destination.searchParams.delete("plan");
  destination.searchParams.delete("billing");
  if (plan) {
    // A plan always continues inside its own product, where its Billing page confirms it.
    const home = isAppPlan(plan) ? "/app" : "/dashboard";
    if (!inArea(destination.pathname, home)) destination = new URL(home, base);
    destination.searchParams.set("plan", plan);
    destination.searchParams.set("billing", billing);
  }
  return destination.pathname + destination.search;
}

/* ---------- Sign-in methods (no passwords) ---------- */

/** Supabase provider ids. Microsoft is Supabase's `azure` provider. */
export type OAuthProvider = "google" | "azure";
export type AuthMethod = OAuthProvider | "email";
export const DEFAULT_AUTH_METHODS = "google,azure,email";
const METHODS: readonly AuthMethod[] = ["google", "azure", "email"];
export const METHOD_LABEL: Record<AuthMethod, string> = { google: "Google", azure: "Microsoft", email: "Email link" };

/**
 * The sign-in options to show, from NEXT_PUBLIC_AUTH_PROVIDERS (comma list, e.g. "google,azure,email").
 * Unknown names are ignored, "microsoft" means azure, order is kept. When nothing usable is listed the email link
 * stays available, so there is always a way in.
 */
export function authMethods(value: string | null | undefined): AuthMethod[] {
  const raw = value?.trim() ? value : DEFAULT_AUTH_METHODS;
  const out: AuthMethod[] = [];
  for (const part of raw.split(",")) {
    const name = part.trim().toLowerCase();
    const method = (name === "microsoft" ? "azure" : name) as AuthMethod;
    if (METHODS.includes(method) && !out.includes(method)) out.push(method);
  }
  return out.length ? out : ["email"];
}

export const isOAuthProvider = (m: string | null | undefined): m is OAuthProvider => m === "google" || m === "azure";

/** The single callback every sign-in returns to, carrying where to continue (plan and billing included). */
export function callbackPath(search: string): string {
  return `/auth/callback?next=${encodeURIComponent(authDestination(search))}`;
}

/** signInWithOAuth / linkIdentity options. Microsoft must be asked for `email`; both show the account picker. */
export function oauthOptions(provider: OAuthProvider, redirectTo: string): { redirectTo: string; scopes?: string; queryParams: Record<string, string> } {
  return provider === "azure"
    ? { redirectTo, scopes: "email", queryParams: { prompt: "select_account" } }
    : { redirectTo, queryParams: { prompt: "select_account" } };
}

/* ---------- The callback ---------- */

export type CallbackError = "cancelled" | "provider_disabled" | "expired" | "other_browser" | "already_linked" | "failed";
export type EmailLinkType = "email" | "magiclink" | "signup" | "email_change";
const LINK_TYPES: readonly string[] = ["email", "magiclink", "signup", "email_change"];

export type CallbackParams =
  | { kind: "code"; code: string; next: string }
  | { kind: "token_hash"; tokenHash: string; type: EmailLinkType; next: string }
  | { kind: "error"; reason: CallbackError; next: string }
  | { kind: "none"; next: string };

/** Turns whatever Supabase or the provider reported into one of a few plain reasons. */
export function callbackError(...parts: (string | null | undefined)[]): CallbackError {
  const text = parts.filter(Boolean).join(" ").toLowerCase();
  if (/not enabled|unsupported provider|provider is disabled|provider_disabled/.test(text)) return "provider_disabled";
  if (/identity_already_exists|already linked|identity is already/.test(text)) return "already_linked";
  if (/code.?verifier|pkce/.test(text)) return "other_browser";
  if (/otp_expired|expired|flow.?state|invalid.*(token|link|code)|(token|link).*invalid|already (been )?used/.test(text)) return "expired";
  if (/access_denied|cancel|declined|consent_required|user_denied/.test(text)) return "cancelled";
  return "failed";
}

/** Reads the callback URL: a PKCE code, an email token hash, or an error (query or fragment). */
export function parseCallback(search: string, hash = ""): CallbackParams {
  const q = new URLSearchParams(search);
  const h = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
  const next = authDestination(search);
  const get = (k: string) => q.get(k) ?? h.get(k);
  if (get("error") || get("error_code") || get("error_description")) {
    return { kind: "error", reason: callbackError(get("error"), get("error_code"), get("error_description")), next };
  }
  const code = z.string().min(1).max(8192).safeParse(q.get("code"));
  if (code.success) return { kind: "code", code: code.data, next };
  const tokenHash = z.string().min(1).max(8192).safeParse(q.get("token_hash"));
  const type = q.get("type") ?? "email";
  if (tokenHash.success && LINK_TYPES.includes(type)) return { kind: "token_hash", tokenHash: tokenHash.data, type: type as EmailLinkType, next };
  return { kind: "none", next };
}

/* ---------- Carried across the provider redirect (sessionStorage, same tab) ---------- */

export const PENDING_KEY = "iv_auth_pending";
const PENDING_TTL_MS = 60 * 60 * 1000;
export type AuthIntent = "login" | "signup" | "link";
/**
 * consentAt: when the signup box was ticked (ISO). marketing: the "Send me tips and product emails" box where it is shown
 * (true/false), absent where it isn't (the default rule then applies, lib/regions.ts). Never holds an email or any other
 * personal detail.
 */
export type PendingAuth = { method: AuthMethod; intent: AuthIntent; consentAt: string | null; at: number; marketing?: boolean };
const pendingSchema = z.object({
  method: z.enum(["google", "azure", "email"]), intent: z.enum(["login", "signup", "link"]),
  consentAt: z.string().max(128).nullable(), at: z.number().int().positive(), marketing: z.boolean().optional(),
}).strict();

export function pendingAuth(method: AuthMethod, intent: AuthIntent, consentAt: string | null, now = Date.now(), marketing: boolean | null = null): string {
  return JSON.stringify({ method, intent, consentAt, at: now, ...(marketing === null ? {} : { marketing }) } satisfies PendingAuth);
}

export function readPendingAuth(raw: string | null | undefined, now = Date.now()): PendingAuth | null {
  if (!raw || raw.length > 4096) return null;
  try {
    const parsed = pendingSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    const p = parsed.data;
    if (now - p.at > PENDING_TTL_MS || p.at > now + 60_000) return null;
    const consentAt = typeof p.consentAt === "string" && !Number.isNaN(Date.parse(p.consentAt)) ? p.consentAt : null;
    return { method: p.method as AuthMethod, intent: p.intent as AuthIntent, consentAt, at: p.at, ...(typeof p.marketing === "boolean" ? { marketing: p.marketing } : {}) };
  } catch {
    return null;
  }
}

/* ---------- After the session exists ---------- */

/** Accounts created this recently count as new sign-ups (an email link stays valid for an hour). */
export const NEW_USER_WINDOW_MS = 24 * 60 * 60 * 1000;
export type SignedInUser = { created_at?: string | null; user_metadata?: Record<string, unknown> | null };

/** The terms acceptance written to user metadata, as the password signup used to write it. */
export function consentMetadata(at: string): { terms_accepted_at: string; aup_accepted_at: string } {
  return { terms_accepted_at: at, aup_accepted_at: at };
}

/** A sign-up we haven't counted yet: created recently, and not marked as counted. */
export function isNewUser(user: SignedInUser, now = Date.now()): boolean {
  const created = Date.parse(user.created_at ?? "");
  if (Number.isNaN(created)) return false;
  return now - created >= -60_000 && now - created <= NEW_USER_WINDOW_MS && !user.user_metadata?.signup_recorded_at;
}

/**
 * What the callback does once signed in:
 * - writes the signup consent carried across the redirect (only if none is on file),
 * - asks for consent when the account has none (someone new who used "Sign in", or an old test account),
 * - counts a new sign-up once (marked with signup_recorded_at), and only after consent.
 */
export function afterSignIn(user: SignedInUser, consentAt: string | null, now = Date.now()): {
  update: Record<string, string> | null; needsConsent: boolean; trackSignUp: boolean;
} {
  const meta = user.user_metadata ?? {};
  const onFile = typeof meta.terms_accepted_at === "string" && meta.terms_accepted_at !== "";
  const update: Record<string, string> = {};
  if (!onFile && consentAt) Object.assign(update, consentMetadata(consentAt));
  const consented = onFile || !!consentAt;
  const trackSignUp = consented && isNewUser(user, now);
  if (trackSignUp) update.signup_recorded_at = new Date(now).toISOString();
  return { update: Object.keys(update).length ? update : null, needsConsent: !consented, trackSignUp };
}

/** Where a failed sign-in goes back to: the page it started from, with a reason and the same continuation. */
export function retryPath(intent: AuthIntent | null | undefined, reason: CallbackError, next: string): string {
  next = authDestination(`?next=${encodeURIComponent(next)}`);
  if (intent === "link") {
    const url = new URL(next, "https://example.com");
    url.searchParams.set("auth_error", reason);
    return url.pathname + url.search;
  }
  const page = intent === "signup" ? "/signup" : "/login";
  return `${page}?error=${reason}${next === "/account" ? "" : `&next=${encodeURIComponent(next)}`}`;
}

/** What people see for each failure, on the sign-in page they are sent back to. */
export const CALLBACK_MESSAGE: Record<CallbackError, string> = {
  cancelled: "Sign-in was cancelled, so nothing changed. Pick an option to try again.",
  provider_disabled: "This sign-in option isn't switched on yet. Use one of the other options below.",
  expired: "That sign-in link has expired or was already used. Send yourself a new one.",
  other_browser: "Open the sign-in link in the same browser you asked for it from, or send a new link here.",
  already_linked: "That account is already linked to a different IntactVoice account.",
  failed: "We couldn't finish signing you in. Try again, or use another option.",
};
export const isCallbackError = (v: string | null | undefined): v is CallbackError => !!v && Object.hasOwn(CALLBACK_MESSAGE, v);
