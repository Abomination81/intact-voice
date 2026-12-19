import { isValidElement, type ReactNode } from "react";
import { brand } from "@/lib/brand";
import { WEB_APP_ON_SALE, apiPlans, appPlans, type Plan } from "@/lib/plans";
import { absoluteUrl, defaultDescription, siteUrl } from "@/lib/seo";

type Json = Record<string, unknown>;

/** Renders structured data. `<` is escaped so a string can never close the script tag. */
export function JsonLd({ data }: { data: Json | Json[] }) {
  return (
    <script type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />
  );
}

/** Plain text of a React node (for FAQ answers written as JSX). Server-side only; ignores hooks and components' render output. */
export function textOf(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number" || typeof node === "bigint") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement(node)) return textOf((node.props as { children?: ReactNode }).children);
  return "";
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

export const organizationLd = (): Json => ({
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": `${siteUrl}/#organization`,
  name: brand.name,
  url: siteUrl,
  logo: absoluteUrl("/icon-512.png"),
  email: brand.supportEmail,
  contactPoint: [{ "@type": "ContactPoint", contactType: "customer support", email: brand.supportEmail, availableLanguage: ["English"] }],
});

export const websiteLd = (): Json => ({
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${siteUrl}/#website`,
  name: brand.name,
  url: siteUrl,
  description: defaultDescription,
  publisher: { "@id": `${siteUrl}/#organization` },
  inLanguage: "en",
});

/**
 * The product with one Offer per plan on sale (src/lib/plans.ts): the web app's plans first, then the API's. Monthly prices.
 * Used on /pricing. No ratings or reviews: we don't have any to cite.
 */
const offer = (p: Plan, product: "app" | "api") => ({
  "@type": "Offer",
  name: product === "app" ? `${p.name} (web app)` : p.name,
  description: `${p.words === null ? "Unlimited words (fair use)" : `${p.words.toLocaleString("en-US")} words`} a month. ${p.tagline}`,
  price: p.monthly.toFixed(2),
  priceCurrency: "USD",
  url: absoluteUrl(`/pricing#${product}`),
  category: product === "app" ? "Web app subscription" : "API subscription",
  priceSpecification: {
    "@type": "UnitPriceSpecification",
    price: p.monthly.toFixed(2),
    priceCurrency: "USD",
    billingDuration: "P1M",
    unitCode: "MON",
  },
});

export const softwareApplicationLd = (): Json => ({
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "@id": `${siteUrl}/#software`,
  name: brand.name,
  applicationCategory: "BusinessApplication",
  operatingSystem: WEB_APP_ON_SALE ? "Web browser; REST API over HTTPS" : "Any (REST API over HTTPS)",
  url: absoluteUrl("/pricing"),
  description: defaultDescription,
  publisher: { "@id": `${siteUrl}/#organization` },
  offers: [...(WEB_APP_ON_SALE ? appPlans.map((p) => offer(p, "app")) : []), ...apiPlans.map((p) => offer(p, "api"))],
});

export const faqLd = (items: { q: string; a: ReactNode }[]): Json => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: items.map((it) => ({
    "@type": "Question",
    name: clean(it.q),
    acceptedAnswer: { "@type": "Answer", text: clean(textOf(it.a)) },
  })),
});

export const breadcrumbLd = (trail: { name: string; path: string }[]): Json => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: trail.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, item: absoluteUrl(t.path) })),
});
