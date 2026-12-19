import type { Metadata } from "next";
import Link from "next/link";
import { Ban, Check, Megaphone, ShieldCheck, X } from "lucide-react";
import { brand } from "@/lib/brand";
import { dataPolicy } from "@/lib/policy";
import { pageMeta } from "@/lib/seo";
import { LegalDoc, LegalNote, type Clause } from "@/components/legal/LegalDoc";
import { ApiLifecycle, TtlBar, VoiceDistill } from "@/components/legal/DataVisuals";
import { LEGAL_UPDATED } from "@/components/legal/policies";

export const metadata: Metadata = pageMeta({
  title: "What happens to your text",
  path: "/legal/data",
  description: `${brand.name} uses your text to run the job and then deletes it. A plain-English walk through what we keep, what we delete, and who processes it.`,
});

const ttl = dataPolicy.jobResultTtlMinutes;

/** Mirrors lib/policy: what is deleted, and when. */
const deleted = [
  "The text you send, once processing finishes",
  "Rewrites and scores, once delivered, or after " + ttl + " minutes if nobody collects them",
  "Writing samples, once a voice profile is built",
  "Your text in request logs: logs keep metadata only",
  "Idempotency records after 24 hours (they never held text)",
];

const hero = (
  <dl className="mt-10 grid grid-cols-3 gap-2 sm:gap-3">
    {[
      { v: `${ttl} min`, k: "longest an uncollected result is held" },
      { v: "0", k: "models trained on your content" },
      { v: "30 days", k: "longest our AI provider's abuse monitoring can keep request data" },
    ].map((s) => (
      <div key={s.k} className="rounded-2xl bg-white p-3.5 shadow-[var(--shadow-card)] hairline sm:rounded-3xl sm:p-6">
        <dt className="sr-only">{s.k}</dt>
        <dd>
          <span className="block whitespace-nowrap font-display text-[22px] font-semibold leading-none tracking-[-0.04em] text-ink sm:text-[44px]">{s.v}</span>
          <span className="mt-2 block text-[11.5px] leading-snug text-muted sm:text-[14px]">{s.k}</span>
        </dd>
      </div>
    ))}
  </dl>
);

const clauses: Clause[] = [
  {
    id: "api", title: "When you send text to the API",
    body: (
      <>
        <p>
          Rewrites run as jobs, so a finished result has to wait somewhere until your system collects it. {dataPolicy.api}
        </p>
        <div className="my-8 rounded-3xl bg-bg-subtle p-5 hairline sm:p-8"><ApiLifecycle ttl={ttl} /></div>
        <TtlBar ttl={ttl} />
        <p className="pt-4">
          Short requests can also run synchronously with <code>async: false</code>, and Detect does by default. Then the result goes back on
          the open connection instead of waiting to be collected. The <Link href="/docs/guides/async-jobs-and-webhooks">async jobs guide</Link> has the details.
        </p>
      </>
    ),
  },
  {
    id: "model-provider", title: "Our model providers",
    body: (
      <>
        <p>
          The relevant part of your text, candidate rewrites and voice samples pass through our AI language-model provider while a job
          runs. {dataPolicy.modelProvider}
        </p>
        <p>
          Our own rewriting and detection models run on rented servers from cloud computing providers. Your text passes through them while a
          job runs. One computing provider we may use keeps a finished job&apos;s output for up to 30 minutes. {dataPolicy.transfers}
        </p>
      </>
    ),
  },
  {
    id: "voices", title: "Voice profiles",
    body: (
      <>
        <p>{dataPolicy.voiceProfiles}</p>
        <div className="my-8 rounded-3xl bg-bg-subtle p-5 hairline sm:p-8"><VoiceDistill /></div>
        <p>You can delete a voice in the dashboard at any time. Deleting it clears the profile&apos;s traits, style card and baseline, including the example sentences. The name, sample and word counts and dates stay as a deleted record.</p>
      </>
    ),
  },
  {
    id: "keep", title: "What we keep, and what we delete",
    body: (
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-3xl bg-white p-6 shadow-[var(--shadow-card)] hairline">
          <p className="flex items-center gap-2 font-display text-[16px] font-semibold text-ink">
            <span className="grid size-7 place-items-center rounded-full bg-human/12 text-human"><Check className="size-4" strokeWidth={2.25} aria-hidden /></span>
            What we keep
          </p>
          <p className="mt-2 text-[13.5px] leading-snug text-muted">What an account can&apos;t run without.</p>
          <ul className="mt-4 space-y-3">
            {dataPolicy.keeps.map((k) => (
              <li key={k} className="flex gap-2.5 text-[14.5px] leading-snug text-ink-2"><Check className="mt-0.5 size-4 shrink-0 text-human" strokeWidth={2} aria-hidden />{k}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-3xl bg-night p-6 text-night-ink shadow-[var(--shadow-float)]">
          <p className="flex items-center gap-2 font-display text-[16px] font-semibold">
            <span className="grid size-7 place-items-center rounded-full bg-white/10 text-[#FF9D7A]"><X className="size-4" strokeWidth={2.25} aria-hidden /></span>
            What we delete
          </p>
          <p className="mt-2 text-[13.5px] leading-snug text-night-muted">Your content, as soon as the job no longer needs it.</p>
          <ul className="mt-4 space-y-3">
            {deleted.map((k) => (
              <li key={k} className="flex gap-2.5 text-[14.5px] leading-snug text-night-ink/90"><X className="mt-0.5 size-4 shrink-0 text-[#FF9D7A]" strokeWidth={2} aria-hidden />{k}</li>
            ))}
          </ul>
        </div>
      </div>
    ),
  },
  {
    id: "processors", title: "Who handles it",
    body: (
      <>
        <p>These kinds of service providers run {brand.name}. The ones marked below handle your text, and only to run a job: our authentication and database provider, our cloud hosting and computing providers, and our AI language-model provider.</p>
        <ul className="grid gap-3 !list-none !space-y-0 !pl-0 sm:grid-cols-2 lg:grid-cols-3">
          {dataPolicy.processors.map((p) => (
            <li key={p.name} className="flex flex-col rounded-2xl bg-white !p-5 hairline">
              <p className="font-display text-[15.5px] font-semibold text-ink">{p.name}</p>
              <p className="mt-1.5 flex-1 text-[13.5px] leading-snug text-muted">{p.purpose}</p>
              <p className="mt-4 border-t border-line pt-3 text-[12px]">
                <span className={p.content ? "rounded-full bg-accent-soft px-2 py-0.5 font-medium text-accent-ink" : "rounded-full bg-bg-subtle px-2 py-0.5 font-medium text-ink-2"}>
                  {p.content ? "Handles your text during a job" : "Never sees your text"}
                </span>
              </p>
            </li>
          ))}
        </ul>
      </>
    ),
  },
  {
    id: "training-selling", title: "Training and selling",
    body: (
      <div className="grid gap-4 sm:grid-cols-2">
        {[
          { icon: Ban, t: "No training", d: dataPolicy.training },
          { icon: ShieldCheck, t: "No selling, no sharing", d: dataPolicy.selling },
        ].map((x) => (
          <div key={x.t} className="relative overflow-hidden rounded-3xl bg-night p-6 text-night-ink">
            <x.icon className="relative size-6 text-[#9DB0FF]" strokeWidth={1.75} aria-hidden />
            <p className="relative mt-4 font-display text-[19px] font-semibold tracking-[-0.015em]">{x.t}</p>
            <p className="relative mt-2 text-[14.5px] leading-relaxed text-night-muted">{x.d}</p>
          </div>
        ))}
      </div>
    ),
  },
  {
    id: "ads", title: "Ads on our marketing pages",
    body: (
      <>
        <LegalNote>
          <span className="flex gap-3">
            <Megaphone className="mt-0.5 size-4 shrink-0 text-accent" strokeWidth={1.75} aria-hidden />
            <span>
              We may advertise on search, social and video platforms. Their tags, and our analytics, run on our marketing pages only after you allow them, and never in the
              dashboard or the documentation. They see which pages you visit on our site. They never see your text.
            </span>
          </span>
        </LegalNote>
        <p>
          The <Link href="/legal/privacy#advertising">Privacy Policy</Link> explains what they receive and how to opt out, and the{" "}
          <Link href="/legal/cookies">Cookie Policy</Link> lists each cookie.
        </p>
      </>
    ),
  },
  {
    id: "questions", title: "Questions and deletion requests",
    body: (
      <p>
        Ask us anything about how your data is handled at{" "}
        <a href={`mailto:${brand.supportEmail}?subject=${encodeURIComponent("Data question")}`}>{brand.supportEmail}</a>. To close your account
        and delete its data, email us from the address on the account; we delete it within 30 days. The{" "}
        <Link href="/legal/privacy">Privacy Policy</Link> and <Link href="/legal/terms#content">Terms of Service</Link> are the binding versions of this page.
      </p>
    ),
  },
];

export default function DataPage() {
  return (
    <LegalDoc href="/legal/data" title="What happens to your text" updated={LEGAL_UPDATED} numbered={false} wide clauses={clauses} hero={hero}
      lede="We use your text to do what you asked, and then we delete it. Here is every step, and the short list of things we do keep." />
  );
}
