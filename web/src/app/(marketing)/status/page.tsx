import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/lib/brand";
import { pageMeta } from "@/lib/seo";
import { Reveal } from "@/components/ui/Reveal";

export const metadata: Metadata = pageMeta({
  title: "Status",
  path: "/status",
  description: `Current availability of the ${brand.name} web app, Rewrite API and Detect API, with launch updates and where to report a problem.`,
});

/** Status page. Replace the launch card with live component status once the production API is monitored. */
export default function StatusPage() {
  return (
    <section className="container-x max-w-[900px] pt-16 pb-24 sm:pt-24 sm:pb-32">
      <Reveal><p className="eyebrow">Status</p></Reveal>
      <Reveal delay={0.05}><h1 className="h-display mt-5">{brand.name} status.</h1></Reveal>

      <Reveal delay={0.1}>
        <div className="mt-10 rounded-[24px] border border-line bg-white p-6 sm:p-8">
          <div className="flex items-start gap-4">
            <span className="mt-2 size-3 shrink-0 rounded-full bg-mixed" aria-hidden />
            <div>
              <h2 className="h-title">Launch preparation</h2>
              <p className="mt-2 text-[17px] leading-relaxed text-muted">
                The API is getting ready for launch. This page will show live status for each part of the service once it&apos;s running.
                Accepted jobs wait in the queue for up to 120 minutes when capacity is short; after that they fail with{" "}
                <code className="font-mono text-[15px] text-ink-2">capacity_unavailable</code> and nothing is billed.
              </p>
            </div>
          </div>
        </div>
      </Reveal>

      <Reveal delay={0.15} className="mt-8 flex flex-wrap gap-x-8 gap-y-3 text-[17px]">
        <a href={`mailto:${brand.supportEmail}`} className="link-more">Email {brand.supportEmail} ›</a>
        <Link href="/docs/quickstart" className="link-more">Read the quickstart ›</Link>
      </Reveal>
    </section>
  );
}
