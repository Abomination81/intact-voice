import { Reveal } from "@/components/ui/Reveal";
import { Button } from "@/components/ui/Button";

/** Dark closing band. Server component; used by pricing and research. */
export function CtaBand({ eyebrow, title, body, primary, secondary }: {
  eyebrow?: string; title: React.ReactNode; body: React.ReactNode;
  primary: { label: string; href: string }; secondary?: { label: string; href: string };
}) {
  return (
    <div className="container-x">
      <Reveal>
        <div className="relative isolate overflow-hidden rounded-[32px] bg-night px-6 py-16 text-center sm:px-12 sm:py-24">
          {eyebrow && <p className="eyebrow justify-center text-[#9DB0FF]">{eyebrow}</p>}
          <h2 className="h-display mx-auto mt-3 max-w-[760px] text-night-ink">{title}</h2>
          <p className="mx-auto mt-5 max-w-[560px] text-[17px] leading-relaxed text-night-muted sm:text-[19px]">{body}</p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button href={primary.href} variant="accent" size="lg" arrow>{primary.label}</Button>
            {secondary && <Button href={secondary.href} variant="night" size="lg">{secondary.label}</Button>}
          </div>
        </div>
      </Reveal>
    </div>
  );
}
