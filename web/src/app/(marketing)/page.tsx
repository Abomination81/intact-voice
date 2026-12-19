import type { Metadata } from "next";
import { brand } from "@/lib/brand";
import { pageMeta } from "@/lib/seo";
import { JsonLd, faqLd, organizationLd, websiteLd } from "@/components/seo/JsonLd";
import { Reveal } from "@/components/ui/Reveal";
import { HomeHero } from "@/components/home/HomeHero";
import { ProofBand } from "@/components/home/ProofBand";
import { TryBox } from "@/components/home/TryBox";
import { Outcomes } from "@/components/home/Outcomes";
import { VoiceSwitcher } from "@/components/home/VoiceSwitcher";
import { WatchDemoButton } from "@/components/home/WatchDemoButton";
import { HowItWorks } from "@/components/home/HowItWorks";
import { TwoWays } from "@/components/home/TwoWays";
import { PricingTeaser } from "@/components/home/PricingTeaser";
import { HomeFaq, homeFaqs } from "@/components/home/HomeFaq";
import { FinalBand } from "@/components/home/FinalBand";

export const metadata: Metadata = pageMeta({
  title: `${brand.name}: AI humanizer with built-in detection`,
  absolute: true,
  path: "/",
  description: "Turn AI drafts into writing that sounds human and sounds like you. Every rewrite keeps its facts and shows the AI-detector score before and after.",
  og: { title: "AI drafts in. Human writing out.", subtitle: brand.tagline },
});

export default function Home() {
  return (
    <>
      <JsonLd data={[organizationLd(), websiteLd(), faqLd(homeFaqs)]} />
      <HomeHero />
      <ProofBand />
      <TryBox />
      <Outcomes />

      <section className="bg-bg-subtle py-24 sm:py-32" id="voices">
        <div className="container-x flex flex-col items-center gap-9">
          <Reveal className="text-center">
            <h2 className="h-display">One draft. Four voices.</h2>
            <p className="mt-3.5 text-[17px] text-muted text-balance sm:text-[19px]">The same facts, written the way different people actually write.</p>
          </Reveal>
          <VoiceSwitcher />
          <WatchDemoButton className="text-[17px]" />
        </div>
      </section>

      <HowItWorks />
      <TwoWays />
      <PricingTeaser />
      <HomeFaq />
      <FinalBand />
    </>
  );
}
