/**
 * Email design tokens. Brand colours come from the IntactVoice brand kit (intactvoice-brand-assets/colors.css).
 * Every colour is inlined (email clients ignore CSS variables); dark-mode overrides live in `darkCss` below and
 * only apply in clients that honour `prefers-color-scheme` (Apple Mail, iOS Mail, Outlook for Mac, Outlook.com).
 * Gmail and Outlook for Windows invert colours themselves, so every pairing here is chosen to survive that too.
 */
import { ERROR_CODES } from "contract";
import { brand } from "@/lib/brand";

export const c = {
  page: "#F3F5FA",
  card: "#FFFFFF",
  line: "#E2E7F1",
  ink: "#0B1B3F",
  body: "#2E3A55",
  muted: "#5A6478",
  faint: "#8A93A6",
  blue: "#2B5BFF",
  blueDark: "#1F47D6",
  mist: "#EEF2FF",
  mistLine: "#DCE3FB",
  green: "#0A7A50",
  greenBg: "#E7F5EE",
  orange: "#C2410C",
  orangeBg: "#FDF0E8",
  orangeLine: "#F6D4C0",
  codeBg: "#0B1B3F",
  codeInk: "#E6ECFF",
} as const;

export const font = {
  body: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Helvetica, Arial, sans-serif",
  display: "Manrope, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Helvetica, Arial, sans-serif",
  mono: "'SF Mono', SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace",
} as const;

/** Absolute origin for links and images. Images must be absolute: email clients have no base URL. */
export const origin = `https://${brand.domain}`;
export const url = (path: string) => `${origin}${path}`;
export const asset = (file: string) => `${origin}/brand/email/${file}`;

/** Routes the emails link to. Kept in one place so a route change is a one-line fix. */
export const routes = {
  // The web app (/app) and the API console (/dashboard) each have their own billing and usage pages.
  appEditor: "/app",
  appBilling: "/app/billing",
  appUsage: "/app/usage",
  appPlans: "/app/billing#plans",
  appVoices: "/app/voices",
  /** Sign in again (Google or Microsoft unlocks the free try), continuing to the editor. */
  signInToApp: "/login?next=%2Fapp",
  /** Public one-click unsubscribe page (the signed token rides along as ?token=). */
  unsubscribe: "/unsubscribe",
  apiDashboard: "/dashboard",
  apiBilling: "/dashboard/billing",
  apiUsage: "/dashboard/usage",
  apiKeys: "/dashboard/keys",
  webhooks: "/dashboard/settings#webhooks",
  webhookGuide: "/docs/guides/async-jobs-and-webhooks",
  quickstart: "/docs/quickstart",
  errors402: "/docs/errors#insufficient_words",
  pricing: "/pricing",
  /** No notification settings exist: usage alert thresholds live on the Usage page. */
  notifications: "/dashboard/usage#alerts",
  accountBilling: "/dashboard/billing",
  terms: "/legal/terms",
  privacy: "/legal/privacy",
} as const;

/** The API's out-of-words error (contract/src ERROR_CODES). Typed so a rename in the contract fails the build. */
const OUT_OF_WORDS: keyof typeof ERROR_CODES = "insufficient_words";
export const ERROR_402 = `${ERROR_CODES[OUT_OF_WORDS]} ${OUT_OF_WORDS}`;

export type Product = "app" | "api";

/**
 * Dark-mode and mobile CSS, injected into <head> by renderEmail.
 * `[data-ogsc]` / `[data-ogsb]` are the selectors Outlook.com adds when it darkens a message.
 */
const dark = {
  page: "#0A0F1C",
  card: "#111829",
  line: "#243049",
  ink: "#F2F5FC",
  body: "#C9D1E3",
  muted: "#97A1B8",
  mist: "#18223B",
  mistLine: "#2A3858",
  link: "#8EA8FF",
  green: "#5FD3A0",
  greenBg: "#10291F",
  orange: "#FF9C6B",
  orangeBg: "#2A1810",
  orangeLine: "#5A2E18",
};

/** [selector, text colour, background colour, border colour] */
const darkMap: [string, string | null, string | null, string | null][] = [
  [".e-page", null, dark.page, null],
  [".e-card", null, dark.card, dark.line],
  [".e-ink", dark.ink, null, null],
  [".e-body", dark.body, null, null],
  [".e-muted", dark.muted, null, null],
  [".e-link", dark.link, null, null],
  [".e-mist", null, dark.mist, dark.mistLine],
  [".e-line", null, null, dark.line],
  [".e-track", null, dark.mistLine, null],
  [".e-green", dark.green, null, null],
  [".e-green-bg", null, dark.greenBg, null],
  [".e-orange", dark.orange, null, null],
  [".e-orange-bg", null, dark.orangeBg, dark.orangeLine],
  [".e-btn2", null, dark.card, dark.mistLine],
  [".e-btn2 a", dark.ink, null, null],
  [".e-codecell", null, "#060A14", dark.line],
];
const rule = (sel: string, decl: string[]) => (decl.length ? `${sel}{${decl.join(";")}}` : "");
/** Apple Mail / iOS / Outlook for Mac: everything. Outlook.com: text colours under [data-ogsc], backgrounds under [data-ogsb]. */
const darkCss = darkMap.map(([s, fg, bg, bd]) => rule(s, [fg && `color:${fg} !important`, bg && `background-color:${bg} !important`, bd && `border-color:${bd} !important`].filter(Boolean) as string[])).join("\n");
const ogsc = darkMap.map(([s, fg]) => (fg ? rule(`[data-ogsc] ${s}`, [`color:${fg} !important`]) : "")).filter(Boolean).join("\n");
const ogsb = darkMap.map(([s, , bg]) => (bg ? rule(`[data-ogsb] ${s}`, [`background-color:${bg} !important`]) : "")).filter(Boolean).join("\n");

export const headCss = `
:root{color-scheme:light dark;supported-color-schemes:light dark}
body{margin:0;padding:0;width:100% !important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
table{border-collapse:collapse;mso-table-lspace:0;mso-table-rspace:0}
img{border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic}
a{text-decoration:none}
a[x-apple-data-detectors]{color:inherit !important;text-decoration:none !important;font-size:inherit !important;font-family:inherit !important;font-weight:inherit !important;line-height:inherit !important}
u + #body a{color:inherit;text-decoration:none;font-size:inherit;font-family:inherit;font-weight:inherit;line-height:inherit}
.e-link:hover{text-decoration:underline !important}
@media only screen and (max-width:620px){
  .e-wrap{padding-left:12px !important;padding-right:12px !important}
  .e-pad{padding-left:24px !important;padding-right:24px !important}
  .e-padt{padding-top:28px !important}
  .e-h1{font-size:23px !important;line-height:30px !important}
  .e-stack{display:block !important;width:100% !important;max-width:100% !important;padding-left:0 !important;padding-right:0 !important}
  .e-stat{padding:12px 10px !important}
  .e-stat-v{font-size:17px !important;line-height:23px !important}
  .e-stat-gap{padding-right:6px !important}
  .e-stepnum{width:38px !important}
  .e-pre{white-space:pre !important;overflow-x:auto !important;font-size:11px !important;line-height:18px !important;word-break:normal !important;overflow-wrap:normal !important}
  .e-codecell{padding:14px !important}
  .e-blockpad{padding-left:0 !important}
  .e-tl-when{width:96px !important;padding-right:8px !important}
  .e-stack-gap{padding-left:0 !important;padding-right:0 !important;padding-bottom:12px !important}
  .e-hide-sm{display:none !important}
  .e-full{width:100% !important}
  .e-full .e-btn-t{width:100% !important}
  .e-full .e-btn-t a{display:block !important}
  .e-big{font-size:30px !important;line-height:36px !important}
  .e-code{font-size:30px !important;letter-spacing:8px !important}
}
@media (prefers-color-scheme:dark){
${darkCss}
}
${ogsc}
${ogsb}
`;
