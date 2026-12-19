"use client";
/**
 * Consent rules that depend on the visitor's country (lib/regions.ts), looked up once per page load from /geo:
 *   - the "access starts now / 14-day withdrawal" acknowledgement on the billing confirmations (EU, EEA and UK),
 *   - the unticked "Send me tips and product emails" box at signup (EU, EEA, UK and Switzerland).
 * If the country is unknown or the lookup fails, both are required, so nobody who needs them can skip them.
 */
import { useEffect, useState } from "react";

type Rules = { startNowConsent: boolean; marketingConsent: boolean };
const STRICT: Rules = { startNowConsent: true, marketingConsent: true };
let lookup: Promise<Rules> | null = null;

function rules(): Promise<Rules> {
  lookup ??= fetch("/geo", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((j: Partial<Rules> | null) => ({ startNowConsent: j?.startNowConsent !== false, marketingConsent: j?.marketingConsent !== false }))
    .catch(() => STRICT);
  return lookup;
}

function useRule(key: keyof Rules): boolean {
  const [required, setRequired] = useState(true);
  useEffect(() => {
    let live = true;
    void rules().then((r) => { if (live) setRequired(r[key]); });
    return () => { live = false; };
  }, [key]);
  return required;
}

/** True when the visitor must tick the start-now box (EU/EEA/UK or unknown). Starts true until the lookup answers. */
export const useStartNowConsentRequired = (): boolean => useRule("startNowConsent");

/** True when marketing emails need an explicit opt-in box (EU/EEA/UK/CH or unknown). Starts true until the lookup answers. */
export const useMarketingConsentRequired = (): boolean => useRule("marketingConsent");
