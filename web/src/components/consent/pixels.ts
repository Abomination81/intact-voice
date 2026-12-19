/**
 * Tag loaders. Each injects the vendor's official snippet once, client-side, after consent.
 * IDs are public and come from NEXT_PUBLIC_* env vars; they are reduced to [A-Za-z0-9_-] before use.
 */
import { tagIds, type ConsentChoice } from "@/lib/consent";

type W = Window & {
  dataLayer?: unknown[];
  gtag?: (...a: unknown[]) => void;
  fbq?: ((...a: unknown[]) => void) & { callMethod?: unknown };
  ttq?: Record<string, ((...a: unknown[]) => void) | undefined>;
  __ivPixels?: { google: boolean; meta: boolean; tiktok: boolean };
  [k: `ga-disable-${string}`]: boolean | undefined;
};

const safe = (id: string) => id.replace(/[^A-Za-z0-9_-]/g, "");
const w = () => window as unknown as W;
const state = () => (w().__ivPixels ??= { google: false, meta: false, tiktok: false });

function inline(id: string, code: string) {
  if (document.getElementById(id)) return;
  const s = document.createElement("script");
  s.id = id;
  s.text = code;
  document.head.appendChild(s);
}

const googleIds = () => [tagIds.ga, tagIds.googleAds].map(safe).filter(Boolean);

const consentSignals = (c: ConsentChoice) => ({
  analytics_storage: c.analytics ? "granted" : "denied",
  ad_storage: c.advertising ? "granted" : "denied",
  ad_user_data: c.advertising ? "granted" : "denied",
  ad_personalization: c.advertising ? "granted" : "denied",
});

/**
 * Google tag with Consent Mode v2. Defaults are all denied; the update right after carries the visitor's choice.
 * Basic mode: gtag.js is not requested at all until the visitor grants analytics or advertising.
 */
export function loadGoogle(c: ConsentChoice) {
  const ids = googleIds();
  if (!ids.length || !(c.analytics || c.advertising)) return;
  if (state().google) return updateGoogle(c);
  inline("iv-gtag-init", `
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
window.gtag = gtag;
gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied', wait_for_update: 500 });
gtag('set', 'ads_data_redaction', true);
gtag('consent', 'update', ${JSON.stringify(consentSignals(c))});
gtag('js', new Date());
${ids.map((id) => `gtag('config', '${id}', { send_page_view: false });`).join("\n")}
`);
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${ids[0]}`;
  document.head.appendChild(s);
  state().google = true;
}

export function updateGoogle(c: ConsentChoice) {
  if (state().google) w().gtag?.("consent", "update", consentSignals(c));
}

export function loadMeta() {
  const id = safe(tagIds.meta);
  if (!id || state().meta) return;
  inline("iv-meta-pixel", `
!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;
s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '${id}');
`);
  state().meta = true;
}

export function loadTikTok() {
  const id = safe(tagIds.tiktok);
  if (!id || state().tiktok) return;
  inline("iv-tiktok-pixel", `
!function (w, d, t) {
w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js",o=n&&n.partner;ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};n=document.createElement("script");n.type="text/javascript",n.async=!0,n.src=r+"?sdkid="+e+"&lib="+t;e=document.getElementsByTagName("script")[0];e.parentNode.insertBefore(n,e)};
ttq.load('${id}');
}(window, document, 'ttq');
`);
  state().tiktok = true;
}

/** Advertising withdrawn after the pixels loaded: tell each vendor to stop. The scripts are gone on the next page load. */
export function revokeAdvertising() {
  if (state().meta) w().fbq?.("consent", "revoke");
  if (state().tiktok) w().ttq?.revokeConsent?.();
}
export function grantAdvertising() {
  if (state().meta) w().fbq?.("consent", "grant");
  if (state().tiktok) w().ttq?.grantConsent?.();
}

/**
 * Called on every client-side route change. On allowed paths it records a page view; anywhere else
 * (e.g. after navigating into /app) it switches the loaded tags off so nothing is measured there.
 */
export function onRoute(pathname: string, allowed: boolean, c: ConsentChoice) {
  const p = state();
  for (const id of googleIds()) w()[`ga-disable-${id}`] = !allowed;
  if (!allowed) {
    if (p.meta) w().fbq?.("consent", "revoke");
    if (p.tiktok) w().ttq?.holdConsent?.();
    return;
  }
  if (p.google && (c.analytics || c.advertising)) w().gtag?.("event", "page_view", { page_path: pathname, page_location: location.href });
  if (c.advertising) {
    if (p.meta) { w().fbq?.("consent", "grant"); w().fbq?.("track", "PageView"); }
    if (p.tiktok) { w().ttq?.grantConsent?.(); w().ttq?.page?.(); }
  }
}
