import type { Metadata } from "next";
import { Reveal } from "@/components/ui/Reveal";
import { JsonLd, faqLd } from "@/components/seo/JsonLd";
import { PricingProvider } from "@/components/pricing/PricingContext";
import { PricingPlans } from "@/components/pricing/PricingPlans";
import { CompareTable } from "@/components/pricing/CompareTable";
import { Faq } from "@/components/pricing/Faq";
import { PricingCta } from "@/components/pricing/PricingCta";
import { faqs } from "@/components/pricing/content";
import { money } from "@/components/pricing/format";
import { FREE_TRY_WORDS } from "@/components/home/home";
import { WEB_APP_ON_SALE, apiPlans, appPlans, price, words } from "@/lib/plans";
import { brand } from "@/lib/brand";
import { pageMeta } from "@/lib/seo";

const appFrom = appPlans[0];
const apiFrom = apiPlans[0];
const apiTop = apiPlans[apiPlans.length - 1];

export const metadata: Metadata = pageMeta({
  title: "Pricing",
  path: "/pricing",
  og: false, // this segment has its own opengraph-image
  // Kept under 160 characters so search results show the whole line.
  description: WEB_APP_ON_SALE
    ? `${brand.name} plans from ${money(price(appFrom, "annual"))}/month billed yearly. First ${FREE_TRY_WORDS} words free. Rewrite in your voice, facts checked, AI-detector scores. API from ${money(price(apiFrom, "annual"))}.`
    : `${brand.name} API plans from ${money(price(apiFrom, "annual"))}/month billed yearly. ${words(apiFrom.words)} to ${words(apiTop.words)} words a month for Rewrite and Detect, with opt-in pay as you go.`,
});

export default function PricingPage() {
  return (
    <PricingProvider>
      <JsonLd data={faqLd(faqs)} />
      <PricingPlans />

      <section id="compare" className="scroll-mt-20 bg-bg-subtle py-24 sm:py-32">
        <div className="container-x max-w-[1000px]">
          <Reveal><h2 className="h-display text-center">Compare plans.</h2></Reveal>
          <Reveal delay={0.05} className="mt-12"><CompareTable /></Reveal>
        </div>
      </section>

      <section id="faq" className="scroll-mt-20 py-24 sm:py-32">
        <div className="container-x max-w-[860px]">
          <Reveal><h2 className="h-display text-center">Billing questions.</h2></Reveal>
          <Reveal delay={0.05} className="mt-12"><Faq items={faqs} /></Reveal>
          <p className="mt-8 text-center text-[15px] text-muted">
            Something else? <a href={`mailto:${brand.supportEmail}`} className="link-more">Email {brand.supportEmail} ›</a>
          </p>
        </div>
      </section>

      <PricingCta />
    </PricingProvider>
  );
}
