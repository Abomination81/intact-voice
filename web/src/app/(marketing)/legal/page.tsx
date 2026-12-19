import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Mail } from "lucide-react";
import { brand } from "@/lib/brand";
import { dataPolicy } from "@/lib/policy";
import { pageMeta } from "@/lib/seo";
import { LEGAL_UPDATED, policies } from "@/components/legal/policies";

export const metadata: Metadata = pageMeta({
  title: "Legal",
  path: "/legal",
  description: `${brand.name} terms, privacy, cookies, payments and acceptable use, and a plain-English guide to what happens to your text.`,
});

const answers = [
  { q: "Do you keep my text?", a: "No. It's deleted when processing finishes, and results are deleted once delivered. A voice profile keeps a few short example sentences from its samples until you delete it.", href: "/legal/data" },
  { q: "Do you sell or share it?", a: "Never. Not with advertisers, data brokers or anyone else.", href: "/legal/privacy#processors" },
  { q: "Can I get a refund?", a: "All payments are final, except where the law requires a refund.", href: "/legal/refunds" },
  { q: "How do I cancel?", a: "In Billing, anytime. You keep access until the paid period ends.", href: "/legal/terms#subscriptions" },
  { q: "Do you train on my text?", a: "No. And our AI language-model provider, which runs our edits with storage off, doesn't train on API data by default.", href: "/legal/privacy#content" },
  { q: "How do I delete my account?", a: "Email us from the address on the account. We delete it within 30 days.", href: "/legal/privacy#rights" },
];

export default function LegalIndexPage() {
  const [featured, ...rest] = policies;
  return (
    <div className="relative">
      <div className="container-x pt-16 pb-24 sm:pt-24 sm:pb-32">
        <p className="eyebrow">Legal</p>
        <h1 className="h-display mt-5 max-w-[820px]">The rules, written to be read.</h1>
        <p className="lede mt-5 max-w-[680px]">
          Our policies in one place. Each page starts with a short summary in plain terms, and the full text follows.
        </p>
        <p className="mt-6 text-[13.5px] text-muted">Last updated <time className="font-medium text-ink-2">{LEGAL_UPDATED}</time></p>

        {/* Featured: the plain-English data explainer */}
        <Link href={featured.href}
          className="group relative mt-12 block overflow-hidden rounded-[24px] bg-night p-7 text-night-ink sm:p-10">
          <div className="relative grid gap-8 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[12.5px] font-medium text-[#B9C7FF] ring-1 ring-inset ring-white/10">
                <featured.icon className="size-3.5" strokeWidth={1.75} aria-hidden /> Start here
              </span>
              <h2 className="mt-5 font-display text-[30px] font-semibold leading-[1.1] tracking-[-0.025em] sm:text-[40px]">{featured.title}</h2>
              <p className="mt-3 max-w-[560px] text-[16px] leading-relaxed text-night-muted">{dataPolicy.api}</p>
            </div>
            <span className="inline-flex h-11 items-center gap-2 self-start rounded-full bg-white px-5 text-[15px] font-medium text-ink md:self-end">
              Read the explainer <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-0.5" aria-hidden />
            </span>
          </div>
        </Link>

        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rest.map((p) => (
            <li key={p.href}>
              <Link href={p.href}
                className="group flex h-full flex-col rounded-[24px] border border-line bg-white p-6 transition-colors duration-300 hover:border-line-strong">
                <span className="grid size-11 place-items-center rounded-2xl bg-bg-subtle text-ink">
                  <p.icon className="size-5" strokeWidth={1.75} aria-hidden />
                </span>
                <h2 className="mt-5 font-display text-[19px] font-semibold tracking-[-0.015em] text-ink group-hover:text-accent">{p.title}</h2>
                <p className="mt-2 flex-1 text-[14.5px] leading-relaxed text-muted">{p.summary}</p>
                <p className="mt-5 flex items-center justify-between border-t border-line pt-4 text-[12.5px] text-muted">
                  <span>Updated {p.updated}</span>
                  <ArrowRight className="size-4 text-ink-2 transition-transform duration-300 group-hover:translate-x-0.5" aria-hidden />
                </p>
              </Link>
            </li>
          ))}
          <li>
            <a href={`mailto:${brand.supportEmail}?subject=${encodeURIComponent("Legal question")}`}
              className="group flex h-full flex-col rounded-[24px] border border-line bg-bg-subtle p-6 transition-colors hover:bg-white">
              <span className="grid size-11 place-items-center rounded-2xl bg-white text-ink-2 hairline">
                <Mail className="size-5" strokeWidth={1.75} aria-hidden />
              </span>
              <h2 className="mt-5 font-display text-[19px] font-semibold tracking-[-0.015em] text-ink">Questions</h2>
              <p className="mt-2 flex-1 text-[14.5px] leading-relaxed text-muted">
                Email <span className="font-medium text-accent">{brand.supportEmail}</span> about any of these policies, or to make a privacy request.
              </p>
              <p className="mt-5 border-t border-line pt-4 text-[12.5px] text-muted">Operated by {brand.legal.entity}</p>
            </a>
          </li>
        </ul>

        <section aria-labelledby="quick" className="mt-20">
          <h2 id="quick" className="h-title">Quick answers</h2>
          <dl className="mt-6 grid gap-px overflow-hidden rounded-[24px] bg-line ring-1 ring-line sm:grid-cols-2">
            {answers.map((x) => (
              <div key={x.q} className="bg-white p-6">
                <dt className="font-display text-[16px] font-semibold text-ink">{x.q}</dt>
                <dd className="mt-1.5 text-[14.5px] leading-relaxed text-muted">
                  {x.a} <Link href={x.href} className="font-medium text-accent hover:underline">Details</Link>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
