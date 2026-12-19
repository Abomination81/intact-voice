"use client";
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { WEB_APP_ON_SALE, type Billing } from "@/lib/plans";

export type Product = "app" | "api";

/**
 * The selected product lives in the URL so deep links work: /pricing#app, /pricing#api, or /pricing?product=api.
 * The web app is the default. Other hashes (#faq, #compare, …) keep whichever product was last chosen.
 * With WEB_APP_ON_SALE off, only the API is shown.
 */
let chosen: Product | null = null;
const listeners = new Set<() => void>();

function urlProduct(): Product | null {
  if (typeof window === "undefined") return null;
  const h = window.location.hash;
  if (h === "#api") return "api";
  if (h === "#app" || h === "#app-plans") return "app";
  const q = new URLSearchParams(window.location.search).get("product");
  return q === "api" ? "api" : q === "app" ? "app" : null;
}

const onUrl = () => {
  const p = urlProduct();
  if (p) chosen = p;
  listeners.forEach((l) => l());
};
/** Next's <Link> changes the hash with pushState, which fires no event: re-read the URL shortly after any click. */
const onClick = () => { for (const ms of [0, 80, 300]) setTimeout(onUrl, ms); };

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (listeners.size === 1) {
    window.addEventListener("hashchange", onUrl);
    window.addEventListener("popstate", onUrl);
    document.addEventListener("click", onClick);
  }
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0) {
      window.removeEventListener("hashchange", onUrl);
      window.removeEventListener("popstate", onUrl);
      document.removeEventListener("click", onClick);
    }
  };
}
const DEFAULT: Product = WEB_APP_ON_SALE ? "app" : "api";
const getSnapshot = (): Product => {
  if (!WEB_APP_ON_SALE) return "api";
  const u = urlProduct();
  if (u) chosen = u; // remembered, so a later #faq or #compare keeps it
  return u ?? chosen ?? DEFAULT;
};
const getServerSnapshot = (): Product => DEFAULT;

function writeProduct(p: Product) {
  if (!WEB_APP_ON_SALE) return;
  chosen = p;
  if (typeof window !== "undefined") {
    const u = new URL(window.location.href);
    u.searchParams.delete("product");
    u.hash = p;
    window.history.replaceState(window.history.state, "", u);
  }
  listeners.forEach((l) => l());
}

type Ctx = {
  product: Product;
  setProduct: (p: Product) => void;
  billing: Billing;
  setBilling: (b: Billing) => void;
};

const PricingCtx = createContext<Ctx | null>(null);

/** Shared pricing-page state: the product (web app by default) and the billing toggle (annual by default). */
export function PricingProvider({ children }: { children: React.ReactNode }) {
  const product = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [billing, setBilling] = useState<Billing>("annual");
  // Leaving /pricing forgets the tab, so a plain /pricing link opens on the default again.
  useEffect(() => () => { chosen = null; }, []);

  const value = useMemo<Ctx>(
    () => ({ product, setProduct: writeProduct, billing, setBilling }),
    [product, billing],
  );
  return <PricingCtx.Provider value={value}>{children}</PricingCtx.Provider>;
}

export function usePricing() {
  const v = useContext(PricingCtx);
  if (!v) throw new Error("usePricing must be used inside <PricingProvider>");
  return v;
}
