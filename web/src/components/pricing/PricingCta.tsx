import { Reveal } from "@/components/ui/Reveal";
import { Button } from "@/components/ui/Button";

/** Closing band for /pricing: solid night, one headline, one button. */
export function PricingCta() {
  return (
    <section className="bg-night py-24 sm:py-32">
      <Reveal className="container-x flex flex-col items-center gap-8 text-center">
        <h2 className="h-display max-w-[760px] text-white">Start with Pro. Change anytime.</h2>
        <Button href="/#try" size="lg">Try it free</Button>
      </Reveal>
    </section>
  );
}
