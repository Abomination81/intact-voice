import { JsonLd, softwareApplicationLd } from "@/components/seo/JsonLd";

/** Structured data for /pricing: the product with one Offer per web app and API plan (from src/lib/plans.ts). */
export default function PricingLayout({ children }: LayoutProps<"/pricing">) {
  return (
    <>
      <JsonLd data={softwareApplicationLd()} />
      {children}
    </>
  );
}
