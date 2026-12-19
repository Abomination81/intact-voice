/**
 * Cookie consent and ad-pixel rules. Read by the consent banner, the pixel loader and the signup flow.
 *
 * - Choice is stored in the first-party cookie `iv_consent` for 6 months as JSON {v:1, analytics, advertising, ts}.
 * - Global Privacy Control (navigator.globalPrivacyControl === true) turns advertising off by default:
 *   "Accept all" then accepts analytics only; advertising needs the visitor's own switch in the dialog.
 * - Pixels load only on dataPolicy.pixelPaths, only after consent, and only when their ID env var is set.
 * - Funnel events (trackEvent) reach a tag only after it has loaded, i.e. only with consent and only on a pixel path.
 */
import { dataPolicy } from "@/lib/policy";
import { isFunnelEvent, isParkable, sanitizeParams, vendorPayloads, type EventParams, type FunnelEvent } from "@/lib/analytics-events";

export const CONSENT_COOKIE = "iv_consent";
export const CONSENT_VERSION = 1;
export const CONSENT_MAX_AGE = 60 * 60 * 24 * 182; // ~6 months, in seconds
export const OPEN_SETTINGS_EVENT = "iv:open-cookie-settings";

export type Consent = { v: typeof CONSENT_VERSION; analytics: boolean; advertising: boolean; ts: number };
export type ConsentChoice = Pick<Consent, "analytics" | "advertising">;

/** Public tag IDs (not secrets). Referenced literally so Next inlines them at build time. */
export const tagIds = {
  ga: process.env.NEXT_PUBLIC_GA_ID || "",
  googleAds: process.env.NEXT_PUBLIC_GOOGLE_ADS_ID || "",
  googleAdsSignupLabel: process.env.NEXT_PUBLIC_GOOGLE_ADS_SIGNUP_LABEL || "",
  googleAdsPurchaseLabel: process.env.NEXT_PUBLIC_GOOGLE_ADS_PURCHASE_LABEL || "",
  meta: process.env.NEXT_PUBLIC_META_PIXEL_ID || "",
  tiktok: process.env.NEXT_PUBLIC_TIKTOK_PIXEL_ID || "",
};

/* ---------- Paths ---------- */

const matches = (pathname: string, prefix: string) =>
  prefix === "/" ? pathname === "/" : pathname === prefix || pathname.startsWith(`${prefix}/`);

/** Signed-in product surfaces, auth flows carrying one-time tokens, dev tools and docs: no banner, no pixels, ever. */
const PRIVATE_PREFIXES = ["/dashboard", "/auth", "/reset-password", "/forgot-password", "/dev", "/docs"];
export const isPrivatePath = (pathname: string) => PRIVATE_PREFIXES.some((p) => matches(pathname, p));

/** Ad and analytics tags may run here (prefix match; "/" matches the homepage only). */
export const isPixelPath = (pathname: string) => !isPrivatePath(pathname) && dataPolicy.pixelPaths.some((p) => matches(pathname, p));

/** The banner appears where a tag could load: marketing pages plus login and signup. */
/** True when at least one analytics or ad tag ID is configured (set on Vercel; inlined at build). */
export const anyTagConfigured = Boolean(tagIds.ga || tagIds.googleAds || tagIds.meta || tagIds.tiktok);
/**
 * The banner asks for consent only where a tag could actually load: a pixel path AND at least one tag configured.
 * With no tag IDs set there is nothing to consent to, so no banner (Cookie settings in the footer still works).
 * Setting any NEXT_PUBLIC_* tag ID and redeploying brings the banner back automatically.
 */
export const showsBanner = (pathname: string) => anyTagConfigured && isPixelPath(pathname);

/* ---------- Cookie ---------- */

export function readConsent(): Consent | null {
  if (typeof document === "undefined") return null;
  const raw = document.cookie.split("; ").find((c) => c.startsWith(`${CONSENT_COOKIE}=`))?.slice(CONSENT_COOKIE.length + 1);
  if (!raw) return null;
  try {
    const c = JSON.parse(decodeURIComponent(raw)) as Partial<Consent>;
    if (c.v !== CONSENT_VERSION || typeof c.analytics !== "boolean" || typeof c.advertising !== "boolean") return null;
    return { v: CONSENT_VERSION, analytics: c.analytics, advertising: c.advertising, ts: Number(c.ts) || 0 };
  } catch {
    return null;
  }
}

export function writeConsent(choice: ConsentChoice): Consent {
  const c: Consent = { v: CONSENT_VERSION, analytics: choice.analytics, advertising: choice.advertising, ts: Date.now() };
  const secure = typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE}=${encodeURIComponent(JSON.stringify(c))}; Max-Age=${CONSENT_MAX_AGE}; Path=/; SameSite=Lax${secure}`;
  return c;
}

export const gpcEnabled = () =>
  typeof navigator !== "undefined" && (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;

export const openCookieSettings = () => window.dispatchEvent(new Event(OPEN_SETTINGS_EVENT));

/* ---------- Funnel events ---------- */

type Gtag = (...args: unknown[]) => void;
type Fbq = (...args: unknown[]) => void;
type Ttq = { track: (event: string, data?: Record<string, unknown>) => void };
type PixelWindow = Window & { gtag?: Gtag; fbq?: Fbq; ttq?: Ttq; __ivPixels?: { google: boolean; meta: boolean; tiktok: boolean } };

export type { EventParams, FunnelEvent };
type Pending = { event: FunnelEvent; data: EventParams; ts: number };

const PENDING_KEY = "iv_pending_conversion";
const PENDING_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Sends a funnel event (src/lib/analytics-events.ts) to every tag that has loaded, and only those.
 *
 * Consent gating, in order:
 *  1. Server render: no-op.
 *  2. Tags load only after the visitor consents (ConsentProvider), so before consent nothing is loaded and nothing is
 *     sent. Analytics-only consent reaches GA4 alone; advertising consent adds Meta and TikTok.
 *  3. Tags never load off dataPolicy.pixelPaths (/app, /dashboard, /auth, ...). An event there is dropped, except
 *     `sign_up` and `purchase`, which are parked in localStorage (only if consent is already on file) and sent by
 *     flushPendingConversion the next time a marketing page opens. Parked events expire after 7 days.
 *  4. Consent given later never replays an earlier event: nothing is queued while consent is missing.
 *
 * Parameters pass through sanitizeParams: a plan id, billing period, sign-in method, value, currency, a word-count
 * bucket or a trial flag. Never an email, name, user id or any text the user wrote. Never throws.
 */
export function trackEvent(event: FunnelEvent, params: EventParams = {}) {
  if (typeof window === "undefined") return;
  try {
    const data = sanitizeParams(params);
    if (fire(event, data)) return;
    if (!isParkable(event) || isPixelPath(location.pathname)) return;
    const c = readConsent();
    if (!c || !(c.analytics || c.advertising)) return;
    localStorage.setItem(PENDING_KEY, JSON.stringify({ event, data, ts: Date.now() } satisfies Pending));
  } catch {
    // Storage blocked or a half-loaded tag: measurement is best effort and must never break the product.
  }
}

/** The original two conversions, now plain funnel events. Kept so older call sites keep compiling. */
export const trackConversion = (event: "sign_up" | "purchase", data: EventParams = {}) => trackEvent(event, data);

/** Sends an event parked by trackEvent outside the pixel paths. Safe to call on every page. */
export function flushPendingConversion() {
  if (typeof window === "undefined") return;
  let pending: Pending | null = null;
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    pending = raw ? (JSON.parse(raw) as Pending) : null;
  } catch {
    return;
  }
  if (!pending) return;
  if (Date.now() - Number(pending.ts) > PENDING_TTL_MS || !isFunnelEvent(pending.event) || !isParkable(pending.event)) {
    try { localStorage.removeItem(PENDING_KEY); } catch { /* ignore */ }
    return;
  }
  if (fire(pending.event, sanitizeParams(pending.data))) {
    try { localStorage.removeItem(PENDING_KEY); } catch { /* ignore */ }
  }
}

/** Sends to the loaded tags. Returns false when nothing could be sent (no tags loaded, or not a pixel path). */
function fire(event: FunnelEvent, data: EventParams): boolean {
  const w = window as PixelWindow;
  const loaded = w.__ivPixels;
  if (!loaded || !(loaded.google || loaded.meta || loaded.tiktok) || !isPixelPath(location.pathname)) return false;
  const v = vendorPayloads(event, data);
  const money = typeof data.value === "number" ? { value: data.value, currency: data.currency ?? "USD" } : {};

  try {
    if (loaded.google && w.gtag) {
      w.gtag("event", v.ga.name, v.ga.params);
      const label = v.adsLabel === "purchase" ? tagIds.googleAdsPurchaseLabel : v.adsLabel === "signup" ? tagIds.googleAdsSignupLabel : "";
      if (tagIds.googleAds && label) w.gtag("event", "conversion", { send_to: `${tagIds.googleAds}/${label}`, ...money });
    }
    if (loaded.meta && w.fbq) w.fbq(v.meta.method, v.meta.name, v.meta.params);
    if (loaded.tiktok && w.ttq) w.ttq.track(v.tiktok.name, v.tiktok.params);
  } catch {
    // A blocked or half-loaded tag must never break the signup or checkout flow.
  }
  return true;
}
