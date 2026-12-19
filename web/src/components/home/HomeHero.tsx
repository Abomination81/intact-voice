import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";
import { BeforeAfterCard } from "./BeforeAfterCard";
import { ctaNote } from "./home";

/** Home hero: the promise, one button, then the product doing it. */
export function HomeHero() {
  return (
    <section className="pt-16 pb-20 sm:pt-28 sm:pb-24 lg:pt-32">
      <div className="container-x flex flex-col items-center text-center">
        <Reveal y={12}>
          <h1 className="h-hero max-w-[1000px]">AI drafts in.<br />Human writing out.</h1>
        </Reveal>
        <Reveal delay={0.08}>
          <p className="lede mt-5 max-w-[680px] text-balance sm:mt-7 sm:text-[22px] sm:leading-[1.45]">
            Rewrite any AI draft so it sounds like you, keeps every fact, and reads as human to AI detectors.
          </p>
        </Reveal>
        <Reveal delay={0.16} className="mt-7 flex w-full flex-col items-center gap-4 sm:mt-8 sm:w-auto sm:flex-row sm:gap-7">
          <Button href="#try" size="lg" className="w-full sm:w-auto">Try it free</Button>
          <Link href="/pricing" className="link-more text-[16px] sm:text-[17px]">See pricing ›</Link>
        </Reveal>
        <Reveal delay={0.2}>
          <p className="mt-4 text-[13px] text-caption sm:mt-6 sm:text-[14px]">{ctaNote}</p>
        </Reveal>
        <div className="mt-12 w-full sm:mt-16">
          <BeforeAfterCard />
        </div>
      </div>
    </section>
  );
}
