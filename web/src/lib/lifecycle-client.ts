"use client";
/**
 * Tells the website who just signed in (POST /api/lifecycle/start), so the engine can grant the free try, record the
 * marketing-email choice and send the welcome email. Fire and forget: `keepalive` lets the request finish while the page
 * navigates on, and nothing waits for it. The access token travels in a header to our own origin only.
 */
export type MarketingSource = "signup_checkbox" | "consent_step";

export function notifySignIn(accessToken: string, marketing: boolean | null, source: MarketingSource | null = null) {
  try {
    void fetch("/api/lifecycle/start", {
      method: "POST",
      keepalive: true,
      cache: "no-store",
      headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
      body: JSON.stringify({ marketing, source }),
    }).catch(() => {});
  } catch { /* never blocks sign-in */ }
}

/** The marketing choice an email-link sign-up stored on the account (signInWithOtp data), if any. */
export function marketingFromMetadata(meta: Record<string, unknown> | null | undefined): boolean | null {
  return typeof meta?.marketing_emails === "boolean" ? meta.marketing_emails : null;
}
