import Link from "next/link";
import { Reveal } from "@/components/ui/Reveal";

/** Quiet close for guides: one line of copy and a single text link to sign up. No button, no band. */
export function QuietCta({ title = "Write with AI and keep it yours.", body }: { title?: React.ReactNode; body?: React.ReactNode }) {
  return (
    <section className="container-x pb-24 sm:pb-32">
      <Reveal>
        <div className="border-t border-line pt-10">
          <p className="font-display text-[22px] leading-[1.25] font-semibold tracking-[-0.02em] text-ink sm:text-[24px]">{title}</p>
          {body && <p className="mt-2 max-w-[620px] text-[17px] leading-relaxed text-muted">{body}</p>}
          <Link href="/#try" className="link-more mt-4 text-[17px]">Try 300 words free ›</Link>
        </div>
      </Reveal>
    </section>
  );
}
