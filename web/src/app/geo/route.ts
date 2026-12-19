/**
 * Visitor region for the consent rules in lib/regions.ts: the EU/EEA/UK start-now consent (billing) and the
 * EU/EEA/UK/CH marketing-email opt-in (signup). Reads the country the hosting edge attaches to the request; returns only
 * the country code and which rules apply, never the IP address.
 */
import { edgeCountry, marketingConsentRequired, startNowConsentRequired } from "@/lib/regions";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const country = edgeCountry(request.headers);
  return Response.json(
    { country, startNowConsent: startNowConsentRequired(country), marketingConsent: marketingConsentRequired(country) },
    { headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } },
  );
}
