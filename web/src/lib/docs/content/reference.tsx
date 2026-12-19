import Link from "next/link";
import { Code } from "@/components/code/Code";
import { DocTable, F, MethodPill, Note } from "@/components/docs/Blocks";
import { endpoints } from "@/lib/api";
import { brand } from "@/lib/brand";
import { apiHref, endpointGroups } from "../nav";
import type { DocContent } from "../types";


/* ---------- API reference intro ---------- */

export const apiIntro: DocContent = {
  href: "/docs/api",
  keywords: "base url rest json versioning model idempotency request id headers",
  intro: <p>A small JSON-over-HTTPS API. {endpoints.length} endpoints, bearer-token auth, predictable errors, and results that say what they did: every rewrite carries a flat <code>summary</code> of its headline numbers, and every field is described on its endpoint page.</p>,
  sections: [
    {
      id: "base-url", title: "Base URL",
      body: (
        <>
          <Code className="my-6" id="api-base" tabs={[{ label: "Base URL", lang: "bash", code: brand.apiBase }]} />
          <p>All requests use HTTPS. Request and response bodies are JSON (<code>Content-Type: application/json</code>), encoded as UTF-8.</p>
        </>
      ),
    },
    {
      id: "auth", title: "Authentication",
      body: <p>Send <code>Authorization: Bearer sk_live_…</code> (or <code>sk_test_…</code>) on every request. See <Link href="/docs/authentication">Authentication</Link>.</p>,
    },
    {
      id: "endpoints", title: "Endpoints",
      body: (
        <div className="my-6 overflow-hidden rounded-2xl border border-night-line">
          {endpointGroups.flatMap((g) => endpoints.filter((e) => e.group === g)).map((e) => (
            <Link key={e.slug} href={apiHref(e)} data-card className="group flex items-center gap-3 border-b border-night-line px-4 py-3 no-underline transition-colors last:border-0 hover:bg-white/[.03]">
              <MethodPill method={e.method} size="xs" className="w-[42px]" />
              <code className="min-w-0 flex-1 truncate font-mono text-[13.5px] text-night-ink">{e.path}</code>
              <span className="hidden text-[13.5px] text-night-muted sm:inline">{e.title}</span>
            </Link>
          ))}
        </div>
      ),
    },
    {
      id: "versioning", title: "Versioning",
      body: (
        <>
          <p>The URL is versioned (<code>/v1</code>) and will only change for breaking changes; new response fields are added without a version change, so ignore fields you don&apos;t know. Models are versioned separately and reported in the <code>model</code> field of every rewrite and detection, for example <code>&quot;model&quot;: &quot;rewrite-2026-10&quot;</code>.</p>
          <p>Model changes are listed in the <Link href="/docs/changelog">changelog</Link>. There is no way to pin an older model yet, and rewrites are not byte-stable between runs.</p>
        </>
      ),
    },
    {
      id: "headers", title: "Useful headers",
      body: (
        <DocTable head={["Header", "Direction", "Purpose"]} rows={[
          [<F key="a">Idempotency-Key</F>, "Request", "Makes POST retries safe for 24 hours (up to 200 characters). A replay answers from the original job; no response text is stored."],
          [<F key="c">X-Request-Id</F>, "Response", "Unique id for this request (req_…). Errors repeat it as error.request_id. Quote it to support."],
          [<F key="b">X-Job-Id</F>, "Response", "The job a request created or replayed (job_…), including POST /voices."],
          [<F key="e">Idempotent-Replayed</F>, "Response", "true when the response is a replay of an earlier request with the same Idempotency-Key."],
          [<F key="d">X-RateLimit-*</F>, "Response", <>See <Link key="l" href="/docs/rate-limits">Rate limits</Link>.</>],
        ]} />
      ),
    },
  ],
};

/* ---------- Changelog ---------- */

const entries: { id: string; date: string; title: string; tags: string[]; body: React.ReactNode }[] = [
  {
    id: "2026-10-06", date: "October 6, 2026", title: "Result summary and per-detector scores", tags: ["Rewrite", "Detect", "Jobs"],
    body: (
      <ul>
        <li>Every rewrite now returns <code>settings</code> (the platform, strength, fidelity and voice it ran with) and <code>summary</code>: before and after AI likelihood and verdicts, facts checked, kept and changed, voice match, structure status, words and processing time.</li>
        <li><code>signals.source</code> and <code>signals.output</code> include each detector&apos;s score (<code>detectors</code>) and <code>confidence</code> without any flag.</li>
        <li>Each fact check has a <code>status</code> (<code>kept</code>, <code>changed</code>, <code>missing</code>); each changed fact has a plain-language <code>explanation</code>; <code>fidelity.review</code> reports the model review. <code>claims_reviewed</code> (always 0) is no longer sent.</li>
        <li><code>include: [&quot;diff&quot;]</code> works like <code>return_diff</code>. Fact positions with <code>include: [&quot;spans&quot;]</code> now point into the text you sent.</li>
        <li>Detections report <code>usage.allowance_words</code>; jobs report <code>result_expires</code>. <code>estimated_seconds</code> now follows measured timings.</li>
      </ul>
    ),
  },
  {
    id: "2026-10-01", date: "October 1, 2026", title: "General availability", tags: ["Rewrite", "Detect", "Voices"],
    body: (
      <ul>
        <li>Rewrite, Detect and Voices on <code>/v1</code> (launch preparation; the public API host isn&apos;t live yet).</li>
        <li>New default models: <code>rewrite-2026-10</code> and <code>detect-2026-10</code>.</li>
        <li><code>fidelity</code> defaults to <code>strict</code>.</li>
      </ul>
    ),
  },
  {
    id: "2026-09-24", date: "September 24, 2026", title: "Calibrated detection", tags: ["Detect"],
    body: <p>Added <code>calibrate_to</code> on <Link href="/docs/api/detect">POST /detect</Link>, and the <code>baseline</code> object on voices. See <Link href="/docs/guides/calibrating-detection">the guide</Link>.</p>,
  },
  {
    id: "2026-09-15", date: "September 15, 2026", title: "Async jobs and signed webhooks", tags: ["Jobs"],
    body: <p><code>async</code> and <code>webhook_url</code> on rewrite and detect, <Link href="/docs/api/jobs-get">GET /jobs/&#123;job_id&#125;</Link>, and <code>Webhook-Signature</code> verification.</p>,
  },
  {
    id: "2026-09-02", date: "September 2, 2026", title: "Thread and email presets", tags: ["Rewrite"],
    body: <p><code>platform</code> accepts <code>thread</code> (returns <code>posts[]</code>) and <code>email</code> (headings removed).</p>,
  },
];

export const changelog: DocContent = {
  href: "/docs/changelog",
  keywords: "release notes updates new versions",
  intro: <Note title="Placeholder entries">These launch-era entries illustrate the format. Dates and items are placeholders until the API ships publicly.</Note>,
  sections: entries.map((e) => ({
    id: e.id, title: e.title,
    body: (
      <div className="relative">
        <div className="-mt-2 mb-4 flex flex-wrap items-center gap-2">
          <time dateTime={e.id} className="text-[13px] text-night-muted">{e.date}</time>
          {e.tags.map((t) => <span key={t} className="rounded-full bg-white/[.05] px-2 py-0.5 text-[11.5px] font-medium text-night-muted ring-1 ring-inset ring-white/10">{t}</span>)}
        </div>
        {e.body}
      </div>
    ),
  })),
};
