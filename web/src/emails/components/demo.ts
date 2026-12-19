/**
 * Demo values for the preview tool (/dev/emails). Never real people, real accounts or real text.
 * Every demo is an API account; the same templates render the web app variants from a web app plan id ("pro").
 */
import type { Billing } from "@/lib/plans";

export const demoUser = { email: "you@acme.example", firstName: "Demo", name: "Demo User", org: "Acme Media" } as const;

/** API account: Pro API, billed annually, words reset on the 14th, renews Sep 14, 2027. */
export const demoApi = {
  planId: "api-pro",
  billing: "annual" as Billing,
  resets: "Oct 14, 2026",
  resetsShort: "Oct 14",
  renews: "Sep 14, 2027",
  since: "Sep 14, 2026",
};

export const demoCard = { brand: "Visa", last4: "4242" } as const;
export const demoDevice = { device: "Chrome on macOS", location: "Austin, Texas, United States", ip: "203.0.113.24" } as const;
