import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/lib/brand";
import { pageMeta } from "@/lib/seo";
import { Reveal } from "@/components/ui/Reveal";

export const metadata: Metadata = pageMeta({
  title: "About",
  path: "/about",
  description: `${brand.name} turns AI-assisted drafts into writing that sounds like you, keeps every fact intact, and shows why text reads as AI.`,
});

export default function AboutPage() {
  const address = brand.legal.mailingAddress as string;
  return (
    <>
      <section className="container-x pt-16 pb-24 sm:pt-24 sm:pb-32">
        <Reveal><p className="eyebrow">About</p></Reveal>
        <Reveal delay={0.05}>
          <h1 className="h-display mt-5 max-w-[820px] text-balance">Less like AI. More like you.</h1>
        </Reveal>
        <Reveal delay={0.1}>
          <div className="mt-8 max-w-[680px] space-y-5 text-[17px] leading-relaxed text-muted">
            <p className="lede text-ink">
              {brand.name} turns AI-assisted drafts into writing that sounds like the person publishing it, without changing what it says.
            </p>
            <p>
              We built it because AI help made every draft faster and every brand sound the same. Readers notice. Detectors disagree with each
              other and rarely say why. And rewriting tools quietly change facts: fourteen days becomes fourteen weeks.
            </p>
            <p>
              So the rewrite checks numbers, units, dates, links, names and claims against your draft, and a changed fact fails the job instead of
              reaching you. Detect gives every sentence an AI-detector score and names the pattern behind it. Your text is deleted after each job.
            </p>
            <p>
              {brand.name} is run by {brand.legal.entity}. We write for publishers, content teams and people writing in their own voice, not for coursework.
            </p>
          </div>
        </Reveal>
        <Reveal delay={0.15} className="mt-8 flex flex-wrap gap-x-8 gap-y-3 text-[17px]">
          <Link href="/product" className="link-more">See the product ›</Link>
          <Link href="/guides/research" className="link-more">Read the research ›</Link>
        </Reveal>
      </section>

      <section id="contact" className="scroll-mt-20 bg-bg-subtle py-24 sm:py-32">
        <div className="container-x">
          <Reveal><h2 className="h-display">Contact.</h2></Reveal>
          <Reveal delay={0.05}>
            <p className="lede mt-5 max-w-[620px]">
              Questions, billing, privacy or a bug: email us. We reply by email, on business days.
            </p>
          </Reveal>
          <Reveal delay={0.1}>
            <a href={`mailto:${brand.supportEmail}`} className="link-more mt-8 text-[21px]">{brand.supportEmail} ›</a>
            {address && <p className="mt-6 text-[15px] leading-relaxed text-muted">{brand.legal.entity}<br />{address}</p>}
          </Reveal>
        </div>
      </section>
    </>
  );
}
