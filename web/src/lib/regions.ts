/**
 * Which consent rules apply where. The country comes from the hosting edge (`x-vercel-ip-country`); only the rule is
 * ever sent to the browser, never the IP address. Unknown countries get the stricter rule. Server and client safe.
 *   start-now consent  EU, EEA and UK consumer law: the billing confirmation's "access starts now" acknowledgement
 *   marketing opt-in   EU, EEA, UK and Switzerland: product and tips emails need an unticked box the person ticks;
 *                      elsewhere they are on by default, with a notice at signup and an unsubscribe link in every email
 */
export const EU_EEA_UK: ReadonlySet<string> = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL",
  "PL", "PT", "RO", "SK", "SI", "ES", "SE", // EU 27
  "IS", "LI", "NO", // EEA
  "GB", // UK
]);
export const MARKETING_OPT_IN: ReadonlySet<string> = new Set([...EU_EEA_UK, "CH"]);

/** The two-letter country the edge attached to a request, or null when unknown. */
export function edgeCountry(headers: Headers): string | null {
  const country = (headers.get("x-vercel-ip-country") ?? "").toUpperCase();
  return /^[A-Z]{2}$/.test(country) && country !== "XX" ? country : null;
}

export const startNowConsentRequired = (country: string | null) => !country || EU_EEA_UK.has(country);
export const marketingConsentRequired = (country: string | null) => !country || MARKETING_OPT_IN.has(country);
