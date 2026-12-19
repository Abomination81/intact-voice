import Link from "next/link";
import { Code } from "@/components/code/Code";
import { DocTable, F, Note, Tip, Warning } from "@/components/docs/Blocks";
import { getEndpoint, samples } from "@/lib/api";
import { brand } from "@/lib/brand";
import { fidelityFailed } from "@/lib/api-examples";
import type { DocContent } from "../types";

const json = (v: unknown) => JSON.stringify(v, null, 2);

export const rateLimits: DocContent = {
  href: "/docs/rate-limits",
  keywords: "429 throttle quota requests per minute concurrency retry-after backoff",
  intro: <p>Requests per minute, concurrent requests and words per minute apply <strong>per API key</strong>, so a runaway batch job on one key can&apos;t starve your production traffic on another. Async jobs in flight and voices count across the workspace. All of them follow your plan.</p>,
  sections: [
    {
      id: "limits", title: "Limits by plan",
      body: (
        <>
          <DocTable head={["Plan", "Requests / min", "Concurrent requests", "Words / min", "Async jobs in flight", "Voices"]} rows={[
            ["Basic API", "60", "5", "150k", "50", "3"],
            ["Pro API", "180", "20", "600k", "500", "15"],
            ["Ultra API", "600", "50", "2M", "5,000", "Unlimited"],
            [<span key="t">Test keys (<code>sk_test_</code>)</span>, "60", "5", "50k", "20", "Unlimited"],
          ]} />
          <p>Deep strength and calibrated Detect need Pro API or Ultra API (<code>403 permission_denied</code> otherwise). Queued jobs run in plan order: Ultra API first.</p>
        </>
      ),
    },
    {
      id: "headers", title: "Rate limit headers",
      body: (
        <>
          <p>Every response to an authenticated API request tells you where you stand, so you can slow down before you hit the wall (responses that fail authentication, and dashboard page loads, don&apos;t carry them):</p>
          <DocTable head={["Header", "Meaning"]} rows={[
            [<F key="a">X-RateLimit-Limit</F>, "Requests allowed in the current one-minute window."],
            [<F key="b">X-RateLimit-Remaining</F>, "Requests left in the window."],
            [<F key="c">X-RateLimit-Reset</F>, "Unix time when the window resets."],
            [<F key="d">X-WordLimit-Remaining</F>, "Words left in the current word-throughput window."],
            [<F key="e">Retry-After</F>, <>Seconds to wait. Only on <code>429</code>.</>],
          ]} />
        </>
      ),
    },
    {
      id: "handling-429", title: "Handling 429",
      body: (
        <>
          <p>Respect <code>Retry-After</code> when present; otherwise back off exponentially with jitter. Rejected requests are never billed.</p>
          <Code className="my-6" id="rl-retry" tabs={[{ label: "retry.ts", lang: "ts", code: `async function withRetry(call: () => Promise<Response>, max = 5) {
  for (let attempt = 0; ; attempt++) {
    const res = await call();
    if (res.status !== 429 && res.status < 500) return res;
    if (attempt >= max) return res;
    const retryAfter = Number(res.headers.get("retry-after"));
    const wait = retryAfter > 0 ? retryAfter * 1000 : Math.min(2 ** attempt * 500, 20000) * (0.5 + Math.random());
    await new Promise((r) => setTimeout(r, wait));
  }
}` }]} />
          <Tip>For large batches, use <Link href="/docs/guides/async-jobs-and-webhooks">async jobs</Link>: creating a job still counts as one request, but the work queues on our side instead of holding a connection and a concurrency slot open.</Tip>
        </>
      ),
    },
  ],
};

const errorRows: [number, string, string, string][] = [
  [400, "invalid_request", "A parameter is missing, has the wrong type or is out of range. error.param names it.", "Fix the request. Don't retry unchanged."],
  [400, "text_too_short", "Detect input under 40 words, or Rewrite input under 20 words.", "Send more text, or skip detection for short snippets."],
  [401, "invalid_api_key", "Missing, malformed or revoked key.", "Check the Authorization header and key mode."],
  [402, "insufficient_words", "Your allowance is used and pay as you go is off, or its monthly cap is reached. Nothing was processed. Also returned when the workspace has no plan.", "Upgrade, or switch on pay as you go (or raise its cap) in Dashboard → Billing."],
  [403, "permission_denied", "The key lacks a scope, a voice from the other mode (test or live) was passed as voice_id or calibrate_to, or the feature needs a higher plan (deep strength, calibrated Detect, more voices).", "Use a key with the scope in error.param, use a voice from the same mode, or upgrade."],
  [404, "not_found", "Unknown voice, job or endpoint, or it belongs to another workspace.", "Check the id and the key's workspace."],
  [409, "idempotency_conflict", "Same Idempotency-Key reused with a different body.", "Use a new key per distinct request."],
  [410, "result_expired", "The job's result was already delivered (sync response, an earlier GET, the event stream or a webhook) or wasn't collected within 60 minutes, so it was deleted.", "Save the result the first time you receive it. Run the request again if you need it (that is billed again)."],
  [413, "text_too_long", "Input over 25,000 words, or a request body over 4 MB.", "Split the document or contact us for higher limits."],
  [422, "fidelity_failed", "Strict mode: a protected fact changed in the output (a number, unit, date, link or preserve string found in code, or a name, quote or claim confirmed by the model review). HTTP 422 on a synchronous request; on an async job it is the job's error and the job.failed webhook. changed_facts lists each change with an explanation. Not billed.", "Retry once, then route to a person."],
  [422, "quality_failed", "Standard or Deep introduced excessive tiny fragments or could not improve the displayed AI-likelihood score of a clearly AI-scored draft. No rewrite is returned and no words are billed. Light edits are exempt; the signal check is also skipped for drafts below the likely-AI band.", "Retry once, then review the draft with an editor."],
  [429, "rate_limited", "Per-key request, concurrency or word limit exceeded, or too many async jobs in flight for the workspace.", "Wait for Retry-After, then back off."],
  [500, "internal_error", "Something failed on our side (on a job: it failed on our side several times). Nothing was billed.", "Retry with backoff; quote request_id to support."],
  [503, "overloaded", "Temporary capacity limit.", "Retry with backoff, or use async jobs."],
  [503, "capacity_unavailable", "An accepted job could not finish within 120 minutes of being accepted because model capacity stayed unavailable. Reported on the job and its job.failed webhook. Nothing was billed and your text was deleted.", "Submit the job again later."],
];

export const errors: DocContent = {
  href: "/docs/errors",
  keywords: "error codes status 400 401 402 403 404 409 410 413 422 429 500 503 fidelity_failed insufficient_words result_expired rate_limited capacity_unavailable",
  intro: <p>Errors use conventional HTTP status codes and a consistent JSON body. Branch on <code>error.code</code>, which is stable; <code>message</code> is for humans and may change.</p>,
  sections: [
    {
      id: "shape", title: "Error object",
      body: (
        <Code className="my-6" id="err-shape" tabs={[{ label: "402 Payment Required", lang: "json", code: json({
          error: {
            type: "billing_error", code: "insufficient_words",
            message: "Your allowance is used and pay as you go is off, or its monthly cap is reached. Nothing was processed. This request needs 6120 words; 2400 are left in this period's allowance.",
            request_id: "req_01JD4R9QT2",
            doc_url: "/docs/errors#insufficient_words",
            words_needed: 6120,
            plan_words_remaining: 2400,
          },
        }) }]} />
      ),
    },
    {
      id: "codes", title: "Error codes",
      body: (
        <DocTable head={["Status", "code", "Cause", "What to do"]} rows={errorRows.map(([s, c, cause, fix]) => [
          <span key="s" id={c} className="font-mono text-[13px]" style={{ color: s >= 500 ? "#ff8a70" : s === 429 || s === 422 || s === 402 ? "#f5a524" : "#c9cbd3" }}>{s}</span>,
          <F key="c">{c}</F>, cause, fix,
        ])} />
      ),
    },
    {
      id: "fidelity-failed", title: "422 fidelity_failed",
      body: (
        <>
          <p>A protected fact changed during rewriting and we refused to return it. No words are billed.</p>
          <Code className="my-6" id="err-fid" tabs={[{ label: "422 Unprocessable Content", lang: "json", code: json(fidelityFailed) }]} />
          <p>See <Link href="/docs/concepts/fidelity">Fidelity checks</Link> for the rules.</p>
        </>
      ),
    },
    {
      id: "retrying", title: "What to retry",
      body: (
        <>
          <ul>
            <li><strong>Retry with backoff:</strong> <code>429</code>, <code>500</code>, <code>503</code>, and network timeouts.</li>
            <li><strong>Retry once, then escalate:</strong> <code>422 fidelity_failed</code> or <code>422 quality_failed</code>.</li>
            <li><strong>Don&apos;t retry:</strong> other <code>4xx</code> codes. The same request will fail the same way.</li>
          </ul>
          <Note>Send an <code>Idempotency-Key</code> header on POST requests so a retry after a timeout can&apos;t bill you twice. A replay answers from the original job (we never store response text): an async request gets the job; a sync request gets its result if the first response never reached you, otherwise <code>410 result_expired</code>.</Note>
        </>
      ),
    },
  ],
};

const usage = getEndpoint("usage")!;
export const usageAndBilling: DocContent = {
  href: "/docs/usage-and-billing",
  keywords: "invoice usage balance cost report alerts spend dashboard export overage pay as you go arrears",
  intro: <p>Usage is recorded per request (metadata only) and rolls up by day, endpoint and API key. Your plan and any pay-as-you-go charges appear on your invoices.</p>,
  sections: [
    {
      id: "reading-usage", title: "Reading usage",
      body: (
        <>
          <p>Call <Link href="/docs/api/usage">GET /usage</Link> with a date range. It&apos;s free and works with a key that only has the <code>usage</code> scope.</p>
          <Code className="my-6" id="ub-req" tabs={samples(usage)} />
          <Code className="my-6" id="ub-res" tabs={[{ label: "200 OK", lang: "json", code: json(usage.example.response) }]} />
        </>
      ),
    },
    {
      id: "balance", title: "Balance",
      body: (
        <DocTable head={["Field", "Meaning"]} rows={[
          [<F key="a">plan_words_remaining</F>, "Words left in this month's allowance (Rewrite uses 1 per word, Detect 1 per 5 scanned). Resets monthly, on annual plans too."],
          [<F key="b">overage_words</F>, "Words billed as pay as you go this month (0 when it's off)."],
          [<F key="c">overage_usd</F>, "Pay-as-you-go charges so far this month, including jobs still running. Billed after the month closes."],
        ]} />
      ),
    },
    {
      id: "invoices", title: "Invoices",
      body: (
        <>
          <p>Plans are billed in advance, monthly or yearly. Pay as you go (if you switched it on) is billed in arrears: after each monthly allowance period closes, a separate invoice is issued for that month&apos;s charges and charged to your subscription&apos;s payment method. Use <code>/usage</code> to inspect consumption.</p>
          <p>Download invoices through the billing portal in <Link href="/dashboard/billing">Dashboard → Billing</Link>.</p>
        </>
      ),
    },
    {
      id: "alerts", title: "Spend alerts",
      body: (
        <>
          <p>Set alerts at any percentage of your monthly words (we suggest 80% and 100%). Enabled webhook endpoints receive the event <code>usage.threshold</code>. The pay-as-you-go cap is your hard spending limit.</p>
          <Tip>Group by <code>key</code> to find which service is spending. Separate keys per service make this useful.</Tip>
        </>
      ),
    },
  ],
};

export const security: DocContent = {
  href: "/docs/security",
  keywords: "privacy retention gdpr dpa encryption training data deletion soc eu ai act article 50",
  intro: <p>What happens to the text you send, how long we keep it, and what we don&apos;t do with it.</p>,
  sections: [
    {
      id: "retention", title: "Data retention",
      body: (
        <>
          <DocTable head={["Data", "Kept", "Notes"]} rows={[
            ["Request logs", "Metadata only", "Time, endpoint, status, word count, timing, error code. Never the request or response body; the database refuses one."],
            ["Your text (job input)", "Until processing finishes", "Deleted when the job succeeds or fails. A queued job keeps it only until it runs."],
            ["Results", "Until delivered or fetched, at most 60 minutes", <>Deleted once your webhook answers <code>2xx</code>, you fetch it with <code>GET /v1/jobs/&#123;id&#125;</code> (or the event stream), or a sync response is sent. Not collected after 60 minutes: deleted. Afterwards <code>GET</code> answers <code>410 result_expired</code>.</>],
            ["Webhook payload copies", "Until delivered, at most 60 minutes", "Deleted on a 2xx or after the last retry; all retries happen within about 40 minutes."],
            ["Idempotency keys", "24 hours", "The key, a hash of the request, the response status and the job ID (for a voice, its text-free reply). Never the text; a replay answers from the job."],
            ["Raw voice samples", "Until the profile is built", "Never stored with the voice; deleted with the profile job's input. Deleting a voice before it's built cancels the job and drops the samples."],
            ["Voice profiles", "Until you delete the voice", "Style measurements, a detector baseline and a style card that quotes 5–8 short sentences from your samples. Deleting a voice clears all three; its name, counts and dates stay as a deleted record."],
            ["Usage records", "For account and billing history", "Word counts and metadata. Never the text."],
          ]} />
          <p>Cleanup runs every minute in the API (and every five minutes in the database as a backstop). Database backups follow the provider&apos;s schedule.</p>
        </>
      ),
    },
    {
      id: "training", title: "Training",
      body: <p>We don&apos;t train models on text sent through the API, on your voice samples, or on outputs. Voice profiles are used only for requests from your workspace.</p>,
    },
    {
      id: "providers", title: "Text processing providers",
      body: (
        <>
          <p>Editing, style analysis and fidelity checks can send submitted text, candidate outputs and voice samples or excerpts to our AI language-model provider. We call its API with storage turned off (<code>store:false</code>).</p>
          <p>The detectors and the humanizer model run on rented servers from cloud computing providers. Each step&apos;s text is sent to the model server for processing; our worker code doesn&apos;t save it and turns off logging of request bodies. One computing provider we may use keeps a finished step&apos;s output for up to 30 minutes.</p>
          <p>Our own deletion rules don&apos;t change provider retention. Our AI language-model provider may keep request data for up to 30 days for abuse monitoring under its own terms. Zero Data Retention approval has not been verified for this deployment. The <Link href="/legal/privacy#processors">Privacy Policy</Link> lists each category of service provider.</p>
        </>
      ),
    },
    {
      id: "availability", title: "Availability and hosting",
      body: (
        <>
          <p>The website runs separately from the API and the model workers.</p>
          <p>Jobs wait in the queue when worker capacity is unavailable. A job that still cannot finish within 120 minutes of being accepted fails with <code>capacity_unavailable</code>: nothing is billed and its text is deleted. Starting a model worker from cold can take several minutes, so the first job after a quiet period is slower than <code>estimated_seconds</code>. We do not offer a contractual uptime guarantee at launch.</p>
          <Note>Check launch availability on the <Link href="/status">status page</Link>. Use async jobs and signed webhooks, and retry transient failures with backoff.</Note>
        </>
      ),
    },
    {
      id: "encryption", title: "Encryption and access",
      body: (
        <ul>
          <li>Public endpoints use HTTPS. Traffic between our own services is encrypted.</li>
          <li>Production access is limited to the service operator.</li>
          <li>API keys are stored hashed; we can&apos;t show a key again after creation.</li>
          <li>Contact support to discuss deployment or retention requirements.</li>
        </ul>
      ),
    },
    {
      id: "eu-ai-act", title: "EU AI Act and disclosure",
      body: (
        <>
          <p>Transparency duties under Article 50 of the EU AI Act apply from <strong>2 August 2026</strong>. Rewrite output is AI-generated text; if you publish it to people in the EU, you may have disclosure obligations. We don&apos;t strip or hide provenance, and we don&apos;t market the API as a way to avoid disclosure.</p>
          <Warning>This isn&apos;t legal advice. Ask your counsel how Article 50 applies to your use case.</Warning>
        </>
      ),
    },
    {
      id: "acceptable-use", title: "Acceptable use",
      body: (
        <p>
          {brand.name} is built for publishers, content teams, agencies and people writing in their own voice. Use by students or in
          academic settings, use for any coursework, exam or educational assessment, use by or for government bodies, and any use to get
          around a government, regulatory or licensing requirement are prohibited. The full terms are in the{" "}
          <Link href="/legal/acceptable-use">Acceptable Use Policy</Link>. Report concerns to{" "}
          <a href={`mailto:${brand.supportEmail}`}>{brand.supportEmail}</a>.
        </p>
      ),
    },
  ],
};
