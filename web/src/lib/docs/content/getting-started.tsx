import Link from "next/link";
import { Code } from "@/components/code/Code";
import { Callout, Card, CardGrid, DocTable, F, Steps, Tip, Warning } from "@/components/docs/Blocks";
import { getEndpoint, samples } from "@/lib/api";
import { brand } from "@/lib/brand";
import { apiPlans, overage, price, upgradeBreakEven, usd, words, yearly } from "@/lib/plans";
import { ShieldCheck, ScanSearch, FingerprintPattern, Webhook } from "lucide-react";
import type { DocContent } from "../types";

const json = (v: unknown) => JSON.stringify(v, null, 2);
const fmt = (n: number | null) => (n === null ? "—" : n.toLocaleString("en-US"));
const rewrite = getEndpoint("rewrite")!;
const detect = getEndpoint("detect")!;

export const quickstart: DocContent = {
  href: "/docs/quickstart",
  keywords: "first request hello world getting started curl",
  intro: (
    <p>
      This page takes you from zero to a working rewrite and a detection result. You need a terminal and an
      account; everything below works with a <strong>test key</strong>, which returns simulated responses with the same fields as
      live ones (no models run) and never uses your plan&apos;s words.
    </p>
  ),
  sections: [
    {
      id: "get-a-key", title: "Get a test key",
      body: (
        <>
          <p>
            Open <Link href="/dashboard">the dashboard</Link>, go to <strong>API keys</strong> and create a key in test mode.
            Test keys start with <code>sk_test_</code>. Copy it once; we only show the full value at creation.
          </p>
          <Code className="my-6" id="qs-env" tabs={[{ label: "Terminal", lang: "bash", code: `export API_KEY="sk_test_..."   # keep this out of source control` }]} />
          <Tip>Store the key in your secret manager or a local <code>.env</code> file that is ignored by git. Never ship it in browser code.</Tip>
        </>
      ),
    },
    {
      id: "first-rewrite", title: "Make your first rewrite",
      body: (
        <>
          <p>
            Send a draft to <code>POST /rewrite</code>. The example below uses a voice id and the <code>blog</code> platform
            preset; you can drop <code>voice_id</code> to use the neutral house voice until you&apos;ve created your own.
          </p>
          <Code className="my-6" id="qs-rewrite" tabs={samples(rewrite)} />
          <p>
            Rewrites are asynchronous by default. The call returns <code>202 Accepted</code> with a job straight away. Its <code>estimated_seconds</code> is a rough processing time for this length and strength once a model worker is running; a cold start can add minutes.
          </p>
          <Code className="my-6" id="qs-rewrite-res" tabs={[{ label: "202 Accepted", lang: "json", code: json(rewrite.example.response) }]} />
          <p>
            Wait for the <code>job.succeeded</code> webhook (sent to <code>webhook_url</code> or your dashboard endpoints), or poll{" "}
            <code>GET /jobs/{"{job_id}"}</code> every few seconds. The finished job carries the rewritten text, the <code>settings</code> it ran
            with, a flat <code>summary</code> of the headline numbers, the fact check, before and after scores with each detector&apos;s score,
            the voice match and the words billed:
          </p>
          <Code className="my-6" id="qs-rewrite-poll" tabs={[{ label: "cURL", lang: "bash", code: `curl ${brand.apiBase}/jobs/job_01JD4QC7 \\\n  -H "Authorization: Bearer $API_KEY"` }]} />
          <Code className="my-6" id="qs-rewrite-result" tabs={[{ label: "Job result", lang: "json", code: json(rewrite.example.result) }]} />
        </>
      ),
    },
    {
      id: "check-fidelity", title: "Check the fidelity report",
      body: (
        <>
          <p>
            Numbers with units, dates and links in the source were extracted and compared against the output in code, and a model review
            compared names, quotes and claims. In the example, <code>14 days</code> survived unchanged (<code>status: &quot;kept&quot;</code>), so{" "}
            <code>fidelity.status</code> is <code>pass</code>.
          </p>
          <p>
            With <code>fidelity: &quot;strict&quot;</code> (the default) a changed fact never ships: the job fails with{" "}
            <code>fidelity_failed</code> (HTTP 422 on a synchronous request) listing each changed fact with a plain explanation, and nothing
            is billed. Read{" "}
            <Link href="/docs/concepts/fidelity">Fidelity checks</Link> for the full rule set.
          </p>
        </>
      ),
    },
    {
      id: "first-detection", title: "Score a text with Detect",
      body: (
        <>
          <p>
            <code>POST /detect</code> returns an overall <code>ai_likelihood</code>, each detector&apos;s own score, a confidence level set
            by length, a score per sentence, and the writing patterns it recognises in each sentence and in the document&apos;s structure, each
            with a plain reason.
          </p>
          <Code className="my-6" id="qs-detect" tabs={samples(detect)} />
          <Callout type="note">A detection score is a signal, not proof of authorship. See <Link href="/docs/concepts/detection-signals">Detection signals</Link> before using scores in any decision about a person.</Callout>
        </>
      ),
    },
    {
      id: "go-live", title: "Go live",
      body: (
        <Steps items={[
          { title: "Create a voice from real samples", body: <p>Upload 2 to 50 pieces (at least 1,200 words in total, varied topics beat more of the same) by the person you write for with <Link href="/docs/api/voices-create">POST /voices</Link>. Pass the returned id as <code>voice_id</code>.</p> },
          { title: "Swap in a live key", body: <p>Create an <code>sk_live_</code> key with only the scopes you need. Live requests use your plan&apos;s monthly words.</p> },
          { title: "Handle failures", body: <p>Treat <code>422 fidelity_failed</code> as a normal outcome (send the draft to a human), and retry <code>429</code> / <code>5xx</code> with backoff. See <Link href="/docs/errors">Errors</Link>.</p> },
        ]} />
      ),
    },
    {
      id: "next-steps", title: "Next steps",
      body: (
        <CardGrid>
          <Card href="/docs/concepts/voices" title="Voices" icon={FingerprintPattern}>What a voice profile measures and how to pick samples.</Card>
          <Card href="/docs/concepts/fidelity" title="Fidelity checks" icon={ShieldCheck} accent="#4ad08a">The facts we lock, and how strict mode fails closed.</Card>
          <Card href="/docs/concepts/detection-signals" title="Detection signals" icon={ScanSearch} accent="#ff8a70">Read scores responsibly: signals, confidence, calibration.</Card>
          <Card href="/docs/guides/async-jobs-and-webhooks" title="Async jobs & webhooks" icon={Webhook} accent="#b39dff">Long documents, background processing, signed callbacks.</Card>
        </CardGrid>
      ),
    },
  ],
};

export const authentication: DocContent = {
  href: "/docs/authentication",
  keywords: "api key bearer token sk_live sk_test rotate revoke scopes 401",
  intro: <p>Every request is authenticated with a secret API key sent as a bearer token. Keys belong to a workspace, carry scopes, and are either live or test.</p>,
  sections: [
    {
      id: "bearer", title: "Sending your key",
      body: (
        <>
          <p>Pass the key in the <code>Authorization</code> header. Requests without a valid key return <code>401</code>. All traffic is HTTPS; plain HTTP is refused, not redirected.</p>
          <Code className="my-6" id="auth-bearer" tabs={[
            { label: "cURL", lang: "bash", code: `curl ${brand.apiBase}/usage?start=2026-10-01&end=2026-10-05 \\\n  -H "Authorization: Bearer $API_KEY"` },
            { label: "TypeScript", lang: "ts", code: `const res = await fetch("${brand.apiBase}/usage?start=2026-10-01&end=2026-10-05", {\n  headers: { Authorization: \`Bearer \${process.env.API_KEY}\` },\n});` },
          ]} />
        </>
      ),
    },
    {
      id: "live-and-test", title: "Live and test keys",
      body: (
        <>
          <p>The prefix tells you the mode at a glance, and the API refuses to mix them (a test key can&apos;t read live voices).</p>
          <DocTable head={["Prefix", "Mode", "Billing", "Behaviour"]} rows={[
            [<F key="l">sk_live_…</F>, "Live", "Uses plan words", "Full models, real voices, counts toward rate limits for your plan."],
            [<F key="t">sk_test_…</F>, "Test", "Never billed", "Same validation, fact checks and response fields. No models run: the text gets the deterministic clean-up and scores are simulated from the text (model names end in -test). Deterministic for a given input apart from ids and timings. Limited to 60 requests/min."],
          ]} />
          <Tip>Use test keys in CI. The text and scores are stable for a given input, so snapshot tests stay stable once ids and timings are ignored, and fidelity failures still surface so you can test your error handling.</Tip>
        </>
      ),
    },
    {
      id: "scopes", title: "Scopes",
      body: (
        <>
          <p>Create restricted keys for each service so a leaked key can do as little as possible.</p>
          <DocTable head={["Scope", "Grants"]} rows={[
            [<F key="a">rewrite</F>, <>POST /rewrite.</>],
            [<F key="b">detect</F>, <>POST /detect.</>],
            [<F key="c">voices</F>, <>POST /voices, GET /voices, GET and DELETE /voices/&#123;voice_id&#125;.</>],
            [<F key="e">usage</F>, <>GET /usage, for billing dashboards and cost alerts.</>],
          ]} />
          <p>A request outside a key&apos;s scopes returns <code>403 permission_denied</code> with the missing scope in <code>error.param</code>. <code>GET /jobs/&#123;job_id&#125;</code> and its event stream need no scope: any key in the same workspace and mode can read a job by id.</p>
        </>
      ),
    },
    {
      id: "rotation", title: "Rotating keys",
      body: (
        <>
          <p>Rotate on a schedule (every 90 days is a sensible default) and immediately if a key might have leaked.</p>
          <Steps items={[
            { title: "Create a new key", body: <p>In <strong>Dashboard → API keys</strong>, create a key with the same scopes and mode. Both keys work until you revoke the old one.</p> },
            { title: "Deploy the new value", body: <p>Update your secret manager and redeploy. Nothing else changes: voices, jobs and usage belong to the workspace, not the key.</p> },
            { title: "Confirm traffic has moved, then revoke", body: <p>Call <Link href="/docs/api/usage">GET /usage</Link> with <code>group_by=key</code>. When the old key shows no requests, revoke it in the dashboard.</p> },
          ]} />
          <Warning title="Suspect a leak?">Revoke the key in the dashboard right away; it fails with <code>401</code> from the next request. In-flight async jobs created by the old key still complete and still deliver webhooks.</Warning>
        </>
      ),
    },
    {
      id: "keep-keys-safe", title: "Keeping keys safe",
      body: (
        <ul>
          <li>Call the API from your server, a queue worker or an edge function, never from a browser or mobile app.</li>
          <li>Give each environment and service its own key, so revoking one doesn&apos;t take down the rest.</li>
          <li>Don&apos;t log the <code>Authorization</code> header. The <code>X-Request-Id</code> response header (<code>req_…</code>) and job ids (<code>job_…</code>) are safe to log and are what support will ask for.</li>
        </ul>
      ),
    },
  ],
};

export const creditsAndPricing: DocContent = {
  href: "/docs/credits-and-pricing",
  keywords: "price cost plan plans billing words annual monthly overage pay as you go cap basic pro ultra 402 insufficient_words",
  intro: (
    <p>
      Every plan includes a monthly allowance of <strong>words</strong>. Rewrite uses one word per input word; Detect uses one word per
      five scanned; voices, jobs and usage reads aren&apos;t billed. On the API there is no free plan and no trial (the web app has a
      one-rewrite free try): test keys return simulated results for integration testing and are never billed.
    </p>
  ),
  sections: [
    {
      id: "rates", title: "How words are counted",
      body: (
        <DocTable head={["Endpoint", "Uses", "Measured on"]} rows={[
          [<F key="a">POST /rewrite</F>, "1 word per input word", "Input words. A rewrite that fails a strict fidelity check isn't billed."],
          [<F key="b">POST /detect</F>, "1 word per 5 scanned", "Input words, rounded up. Calibrated requests count the same."],
          [<F key="c">POST /voices</F>, "Not billed", "3 voices on Basic API, 15 on Pro API, unlimited on Ultra API."],
          [<F key="d">GET /jobs, /usage, /voices</F>, "Not billed", "—"],
        ]} />
      ),
    },
    {
      id: "worked-example", title: "A worked example",
      body: (
        <>
          <p>A content team checks a 1,500-word draft, rewrites it in a client&apos;s voice, and checks the result:</p>
          <DocTable head={["Step", "Words in", "Allowance used"]} rows={[
            ["Detect the draft", "1,500", "300"],
            ["Rewrite (blog, standard)", "1,500", "1,500"],
            ["Detect the output, calibrated", "1,560", "312"],
            [<strong key="t">Total</strong>, "", <strong key="tt">2,112</strong>],
          ]} />
          <p>The rewrite response already includes before and after scores, with each detector&apos;s score, in <code>signals</code> and <code>summary</code> (add <code>include: [&quot;signals_detail&quot;]</code> for per-sentence reasons), so the two detect calls are optional; skipping them brings this to 1,500 words.</p>
        </>
      ),
    },
    {
      id: "plans", title: "Plans",
      body: (
        <>
          <DocTable head={["Plan", "Monthly", "Annual (per month)", "Words / month", "Includes"]} rows={apiPlans.map((p) => [
            p.name, `${usd(p.monthly, false)}/mo`, `${usd(price(p, "annual"))}/mo, billed ${usd(yearly(p), false)} yearly`, words(p.words),
            p.id === "api-basic" ? "60 req/min, 3 voices, light and standard strength" : p.id === "api-pro" ? "180 req/min, 15 voices, deep strength, calibrated Detect" : "600 req/min, unlimited voices, deep strength, calibrated Detect, highest queue priority",
          ])} />
          <p>
            Annual billing is 10 months&apos; price for 12. Annual plans still reset the word allowance every month; unused words don&apos;t
            roll over. Switch plans or billing period in the billing portal from <Link href="/dashboard/billing">Dashboard → Billing</Link>:
            an upgrade adds the extra words for the rest of the month right away, a downgrade applies from the next reset.
            Need more than 1M words a month? Email <a href={`mailto:${brand.supportEmail}`}>{brand.supportEmail}</a>.
          </p>
        </>
      ),
    },
    {
      id: "pay-as-you-go", title: "Pay as you go",
      body: (
        <>
          <p>
            When the month&apos;s words run out you can upgrade, or switch on <strong>pay as you go</strong> in Dashboard → Billing. It&apos;s
            off by default. While it&apos;s on, words past your allowance cost <strong>{usd(overage.api.per1k)} per 1,000</strong>, counted per
            started 1,000 words per request (a request that goes 300 words over costs {usd(overage.api.per1k)}). You choose a monthly spend cap
            ({overage.api.capOptions.map((c) => usd(c, false)).join(", ")}; {usd(overage.api.defaultCap, false)} by default). Charges are billed
            monthly in arrears, on monthly and annual plans alike, as a separate invoice after the month closes.
          </p>
          <p>
            With pay as you go off, or when a request would pass the cap, the request is refused before any work with{" "}
            <Link href="/docs/errors#insufficient_words"><code>402 insufficient_words</code></Link>: &ldquo;Your allowance is used and pay as you go
            is off, or its monthly cap is reached. Nothing was processed.&rdquo; This hard stop can&apos;t be turned off.
          </p>
          <Tip>Upgrading beats pay as you go past a point: on Basic API, more than about {fmt(upgradeBreakEven(apiPlans[0], "monthly"))} extra words in a month cost more than moving to Pro API (monthly billing).</Tip>
        </>
      ),
    },
    {
      id: "not-billed", title: "What is never billed",
      body: (
        <ul>
          <li>Rewrites that return <code>422 fidelity_failed</code> in strict mode.</li>
          <li>Any request that returns a <code>4xx</code> or <code>5xx</code> error.</li>
          <li>Anything sent with a <code>sk_test_</code> key (simulated results, for integration testing).</li>
          <li>Voice profiles, polling jobs and reading usage.</li>
        </ul>
      ),
    },
  ],
};
