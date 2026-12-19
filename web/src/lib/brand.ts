/**
 * Single source of truth for the product name.
 * Change these values and every page, doc and dashboard view updates.
 */
export const brand = {
  name: "IntactVoice",
  domain: process.env.NEXT_PUBLIC_SITE_DOMAIN || "example.com",
  apiBase: (process.env.NEXT_PUBLIC_API_BASE || "http://127.0.0.1:8710").replace(/\/+$/, "") + "/v1",
  tagline: "Writing that sounds more human and more like you. Detection that shows its work.",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@example.com",
  /** Legal details used by Terms, Privacy and emails. */
  legal: {
    entity: "IntactVoice",
    governingLaw: "the State of Nevada, USA",
    mailingAddress: "", // still needed for marketing-email footers (CAN-SPAM); not shown on the website
  },
} as const;
