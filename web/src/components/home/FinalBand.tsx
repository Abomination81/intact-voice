import { Button } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";
import { ctaNote } from "./home";

/** Closing band: solid night, one button. */
export function FinalBand() {
  return (
    <section className="bg-night py-24 sm:py-32">
      <Reveal className="container-x flex flex-col items-center gap-7 text-center">
        <h2 className="font-display text-[40px] leading-[1.02] font-extrabold tracking-[-0.04em] text-white text-balance sm:text-[56px] lg:text-[72px]">Write like yourself again.</h2>
        <Button href="/#try" size="lg" className="w-full sm:w-auto">Try it free</Button>
        <p className="text-[13px] text-night-muted sm:text-[14px]">{ctaNote}</p>
      </Reveal>
    </section>
  );
}
