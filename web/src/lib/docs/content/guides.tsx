import Link from "next/link";
import { Code } from "@/components/code/Code";
import { DocTable, F, Note, Steps, Tip, Warning } from "@/components/docs/Blocks";
import { brand } from "@/lib/brand";
import { rewriteQueued, rewriteResult } from "@/lib/api-examples";
import type { DocContent } from "../types";

const json = (v: unknown) => JSON.stringify(v, null, 2);
const base = brand.apiBase;

export const rewriteBlogPost: DocContent = {
  href: "/docs/guides/rewrite-a-blog-post",
  keywords: "tutorial pipeline blog seo content team publish review diff",
  intro: (
    <p>
      This guide builds the pipeline most content teams end up with: a draft comes in, gets rewritten in the author&apos;s voice with
      every fact checked, and lands in front of an editor with a diff and a before/after detection score. Code is TypeScript on Node 20+;
      the same calls work from any language.
    </p>
  ),
  sections: [
    {
      id: "overview", title: "The pipeline",
      body: (
        <Steps items={[
          { title: "Create a voice once per author", body: <p>Build it from the author&apos;s published posts and store the id with the author record.</p> },
          { title: "Rewrite with strict fidelity", body: <p>Use the <code>blog</code> preset, protect anything legal or commercial with <code>preserve</code>, and ask for a diff.</p> },
          { title: "Branch on the outcome", body: <p>Pass → send to the editor. <code>fidelity_failed</code> → retry once, then hand the original to a person.</p> },
          { title: "Review and publish", body: <p>Show the editor the diff, the fidelity checks and the before/after scores.</p> },
        ]} />
      ),
    },
    {
      id: "create-voice", title: "1. Create the author's voice",
      body: (
        <>
          <p>Collect 5–10 posts the author wrote without AI help. Pass the raw text.</p>
          <Code className="my-6" id="g-voice" tabs={[{ label: "voice.ts", lang: "ts", code: `const res = await fetch("${base}/voices", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.API_KEY}\`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    name: "Dana, company blog",
    samples: posts.map((p) => p.text), // 2–50 samples, ≥ 1,200 words total
    platforms: ["blog"],
  }),
});
const voice = await res.json();
await db.authors.update(author.id, { voice_id: voice.id }); // e.g. "voice_8f2k1x"` }]} />
        </>
      ),
    },
    {
      id: "rewrite", title: "2. Rewrite the draft",
      body: (
        <>
          <Code className="my-6" id="g-rewrite" tabs={[{ label: "rewrite.ts", lang: "ts", code: `const headers = { Authorization: \`Bearer \${process.env.API_KEY}\`, "Content-Type": "application/json" };

async function rewriteDraft(draft: string, voiceId: string) {
  const res = await fetch("${base}/rewrite", {
    method: "POST",
    headers: { ...headers, "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({
      text: draft,
      voice_id: voiceId,
      platform: "blog",
      strength: "standard",
      fidelity: "strict",
      preserve: ["Terms apply.", "Pro plan"],
      return_diff: true,
    }),
  });
  const job = await res.json(); // 202: rewrites run as jobs by default
  return finished(job.id);
}

// Polls until the job ends. Use a webhook instead in production (see Async jobs & webhooks).
async function finished(jobId: string) {
  for (let delay = 2000; ; delay = Math.min(delay * 2, 15000)) {
    await new Promise((r) => setTimeout(r, delay));
    const job = await (await fetch(\`${base}/jobs/\${jobId}\`, { headers })).json();
    if (job.status === "succeeded") return { status: 200, body: job.result };
    if (job.status === "failed") return { status: job.error.code === "fidelity_failed" ? 422 : 500, body: { error: job.error } };
  }
}` }]} />
          <Tip>A rewrite of a long draft can take a few minutes, longer after a quiet period while a model worker starts. <code>async: false</code> waits at most 120 seconds and then hands you the job instead. See <Link href="/docs/guides/async-jobs-and-webhooks">Async jobs &amp; webhooks</Link>.</Tip>
        </>
      ),
    },
    {
      id: "handle-outcome", title: "3. Handle the outcome",
      body: (
        <>
          <p>A strict rewrite has three outcomes worth handling explicitly. Everything else is a normal error (see <Link href="/docs/errors">Errors</Link>).</p>
          <Code className="my-6" id="g-outcome" tabs={[{ label: "pipeline.ts", lang: "ts", code: `let result = await rewriteDraft(draft, author.voice_id);

if (result.status === 422 && result.body.error?.code === "fidelity_failed") {
  // A fact moved (e.g. "14 days" -> "14 weeks"). Not billed. One retry usually fixes it.
  result = await rewriteDraft(draft, author.voice_id);
}

if (result.status === 200) {
  const { summary } = result.body; // the headline numbers in one flat object
  await review.create({
    original: draft,
    rewritten: result.body.text,
    diff: result.body.diff,
    checks: result.body.fidelity.checks, // each fact with status kept | changed | missing
    before: summary.ai_likelihood_before,
    after: summary.ai_likelihood_after,
    structure: result.body.structure, // strong | weak | not_replanned, with a note
  });
} else {
  // Still failing: hand the original to an editor with the changed facts attached.
  await review.escalate({ original: draft, reason: result.body.error });
}` }]} />
          <Warning>Don&apos;t fall back to <code>fidelity: &quot;standard&quot;</code> automatically. It returns text with changed facts marked as warnings, which is only safe when a person reads every warning.</Warning>
        </>
      ),
    },
    {
      id: "review", title: "4. Review the diff",
      body: (
        <>
          <p>With <code>return_diff: true</code> (or <code>include: [&quot;diff&quot;]</code>) the response includes word-level operations you can render as tracked changes:</p>
          <Code className="my-6" id="g-diff" tabs={[{ label: "diff", lang: "json", code: json([
            { op: "replace", from: "Many businesses struggle to create useful blog posts because", to: "Most blog posts go wrong before anyone writes a word:" },
            { op: "equal", text: " the writer " },
            { op: "replace", from: "receives only a topic.", to: "gets a topic and nothing else." },
          ]) }]} />
          <p>Show reviewers the <code>fidelity.checks</code> list next to the diff. Seeing &ldquo;14 days ✓&rdquo; is faster than re-reading the policy paragraph.</p>
        </>
      ),
    },
    {
      id: "flagged-content", title: "Content that tends to be flagged",
      body: (
        <>
          <p>
            Rewrites rebuild a draft from its facts with a new plan, which is what most detectors key on. Some content still tends to be flagged
            whatever we do, because people rarely write it that way: the format itself reads as generated.
          </p>
          <ul>
            <li><strong>Schedules and spec lists</strong> written as rows of <code>Label: value</code> lines (class timetables, feature grids, pricing tiers).</li>
            <li><strong>Formulaic advice topics</strong> AI writes constantly, such as &quot;how I price my freelance work&quot; or &quot;my checklist for buying a used car&quot;. The set of facts itself is familiar.</li>
            <li><strong>Templated social formats</strong>: emoji or hashtag posts, numbered threads, and closing morals (&quot;six months in and I&apos;m glad I did it&quot;).</li>
            <li><strong>Very short texts</strong> under about 150 words, where there is too little to rebuild.</li>
          </ul>
          <p>
            Each rewrite returns <code>structure.status</code>: <code>strong</code> (rebuilt with a new plan), <code>weak</code> (much of the draft&apos;s order survived,
            or the format is templated) or <code>not_replanned</code>. Weak results come with a <code>note</code>. Detector results vary by tool and change over
            time; treat scores as a signal, not a guarantee.
          </p>
        </>
      ),
    },
    {
      id: "scores", title: "5. Read the before/after scores",
      body: (
        <>
          <p><code>signals.source</code> and <code>signals.output</code> are Detect API scores for the draft and the rewrite, each with a verdict, a confidence and every detector&apos;s own score in <code>detectors</code>; <code>summary.ai_likelihood_before</code> and <code>ai_likelihood_after</code> repeat the two headline numbers. Add <code>include: [&quot;signals_detail&quot;]</code> to get both full detections, with a score per sentence and the named patterns and reasons. They&apos;re a quick check that the rewrite moved away from stock AI patterns, not a promise about any third-party detector.</p>
          <Note>For a writer whose own style scores high on generic detectors, compare against their baseline instead. See <Link href="/docs/guides/calibrating-detection">Calibrating detection to a writer</Link>.</Note>
        </>
      ),
    },
  ],
};

export const asyncJobs: DocContent = {
  href: "/docs/guides/async-jobs-and-webhooks",
  keywords: "async background job queue webhook callback signature hmac verify retries idempotency",
  intro: <p>Long rewrites take longer than a sensible HTTP timeout. Send them as jobs, then receive the result on a signed webhook (or poll for it).</p>,
  sections: [
    {
      id: "when", title: "When to use async",
      body: (
        <ul>
          <li>Every rewrite: rewrites are async by default, because they take from under a minute to several minutes. <code>async: false</code> holds the connection for at most 120 seconds and then returns the job anyway.</li>
          <li>Detections of long texts (<code>async: true</code> on POST /detect) and voice builds (always async).</li>
          <li>Batch work: content migrations, back-catalogue rewrites, nightly detection sweeps.</li>
          <li>Serverless callers with short execution limits.</li>
        </ul>
      ),
    },
    {
      id: "create", title: "Create a job",
      body: (
        <>
          <p>Rewrites are async by default; add a <code>webhook_url</code> (or set up endpoints in the dashboard). The API responds immediately with <code>202 Accepted</code> and a job:</p>
          <Code className="my-6" id="j-create" tabs={[
            { label: "cURL", lang: "bash", code: `curl -X POST ${base}/rewrite \\
  -H "Authorization: Bearer $API_KEY" \\
  -H "Content-Type: application/json" \\
  -H "Idempotency-Key: 4f1c8a2e-migrate-post-2291" \\
  -d '{
    "text": "…",
    "voice_id": "voice_8f2k1x",
    "platform": "blog",
    "webhook_url": "https://example.com/webhooks/rewrite"
  }'` },
            { label: "202 Accepted", lang: "json", code: json(rewriteQueued) },
          ]} />
        </>
      ),
    },
    {
      id: "poll", title: "Polling",
      body: (
        <>
          <p>Without a webhook, poll <Link href="/docs/api/jobs-get">GET /jobs/&#123;job_id&#125;</Link> with backoff. Polling is free but counts toward your request rate limit.</p>
          <Warning>We don&apos;t keep results. The first <code>GET</code> that returns a finished job&apos;s result (or a <code>2xx</code> from your webhook) deletes it, and anything not collected within 60 minutes is deleted. After that, <code>GET</code> answers <code>410 result_expired</code>. Save the result when you receive it.</Warning>
          <Code className="my-6" id="j-poll" tabs={[{ label: "poll.ts", lang: "ts", code: `async function waitForJob(id: string) {
  for (let delay = 1000; ; delay = Math.min(delay * 2, 15000)) {
    const res = await fetch(\`${base}/jobs/\${id}\`, {
      headers: { Authorization: \`Bearer \${process.env.API_KEY}\` },
    });
    const job = await res.json();
    if (job.status === "succeeded") return job.result;
    if (job.status === "failed") throw new Error(job.error.code);
    await new Promise((r) => setTimeout(r, delay));
  }
}` }]} />
        </>
      ),
    },
    {
      id: "payload", title: "Webhook payload",
      body: (
        <>
          <p>When a job finishes we <code>POST</code> an event to its <code>webhook_url</code> and to your dashboard endpoints subscribed to that event. <code>job.succeeded</code> carries the whole job with its result (the same Rewrite or Detection object GET /jobs returns, including <code>summary</code>); <code>job.failed</code> carries the job with the same error object the synchronous API would have returned (for example <code>fidelity_failed</code> with <code>changed_facts</code>). Dashboard endpoints can also receive <code>voice.ready</code> (the voice), <code>usage.threshold</code> (<code>threshold_percent</code>, <code>used_percent</code>) and <code>key.revoked</code> (<code>key_id</code>).</p>
          <Code className="my-6" id="j-payload" tabs={[
            { label: "Headers", lang: "bash", code: `POST /webhooks/rewrite HTTP/1.1
Content-Type: application/json
Webhook-Id: evt_01JD4QD1X8
Webhook-Signature: t=1791100042,v1=5c3e0f9b2a…` },
            { label: "Body (excerpt)", lang: "json", code: json({ id: "evt_01JD4QD1X8", type: "job.succeeded", created: 1791110459, data: { id: "job_01JD4QC7", object: "job", type: "rewrite", status: "succeeded", completed: 1791110459, result: { id: rewriteResult.id, object: "rewrite", text: "…", summary: rewriteResult.summary, fidelity: { status: "pass", "…": "…" }, usage: rewriteResult.usage } } }) },
          ]} />
        </>
      ),
    },
    {
      id: "verify", title: "Verify the signature",
      body: (
        <>
          <p>
            Your workspace has one signing secret (<code>whsec_…</code>) in the dashboard; it signs deliveries to every endpoint and{" "}
            <code>webhook_url</code>. The signature is an HMAC-SHA256 of{" "}
            <code>{"{t}.{raw body}"}</code>. Verify it against the <strong>raw</strong> request body, before parsing JSON, and reject
            timestamps older than five minutes to block replays.
          </p>
          <Code className="my-6" id="j-verify" tabs={[
            { label: "Next.js route", lang: "ts", code: `import crypto from "node:crypto";

const TOLERANCE_S = 300;

export async function POST(req: Request) {
  const raw = await req.text(); // raw body: don't JSON.parse first
  const header = req.headers.get("webhook-signature") ?? "";
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=") as [string, string]));
  const t = Number(parts.t);

  if (!t || Math.abs(Date.now() / 1000 - t) > TOLERANCE_S) {
    return new Response("stale or missing timestamp", { status: 400 });
  }

  const expected = crypto
    .createHmac("sha256", process.env.WEBHOOK_SECRET!)
    .update(\`\${t}.\${raw}\`)
    .digest("hex");

  const a = Buffer.from(expected);
  const b = Buffer.from(parts.v1 ?? "");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return new Response("bad signature", { status: 401 });
  }

  const event = JSON.parse(raw);
  await queue.add(event.id, event); // dedupe on event.id, do the work async
  return new Response(null, { status: 204 });
}` },
            { label: "Python (Flask)", lang: "python", code: `import hmac, hashlib, os, time
from flask import Flask, request, abort

app = Flask(__name__)
TOLERANCE_S = 300

@app.post("/webhooks/rewrite")
def rewrite_webhook():
    raw = request.get_data()  # bytes, before any JSON parsing
    parts = dict(p.split("=", 1) for p in request.headers.get("Webhook-Signature", "").split(","))
    t = int(parts.get("t", 0))

    if not t or abs(time.time() - t) > TOLERANCE_S:
        abort(400)

    signed = f"{t}.".encode() + raw
    expected = hmac.new(os.environ["WEBHOOK_SECRET"].encode(), signed, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, parts.get("v1", "")):
        abort(401)

    event = request.get_json()
    enqueue(event["id"], event)  # dedupe on event id
    return "", 204` },
          ]} />
        </>
      ),
    },
    {
      id: "retries", title: "Retries and idempotency",
      body: (
        <>
          <DocTable head={["Behaviour", "Detail"]} rows={[
            ["Success", <>Any <code>2xx</code> within 10 seconds. Do slow work after responding.</>],
            ["Retries", "6 retries after 30s, 1m, 2m, 5m, 10m and 20m (the last about 40 minutes after the first attempt), then the delivery is marked failed. The payload copy is deleted on success, after the last retry, or after 60 minutes at most."],
            ["Ordering", <>Not guaranteed. Use <code>created</code> and the job status, not arrival order.</>],
            ["Duplicates", <>Possible. Deduplicate on <code>Webhook-Id</code> / <code>event.id</code>.</>],
            ["Idempotency-Key", "Send one on job creation. Repeating a request with the same key within 24 hours returns the original job instead of starting (and billing) a new one. We keep only the key, a request hash, the response status and the job ID."],
          ]} />
        </>
      ),
    },
  ],
};

export const calibrating: DocContent = {
  href: "/docs/guides/calibrating-detection",
  keywords: "calibrate_to baseline writer formal non-native false positive relative score",
  intro: (
    <p>
      Generic detectors compare text against an average writer. Some real people sit far from that average: very formal, very consistent,
      writing in a second language. Calibration compares text against <strong>that person&apos;s own</strong> writing instead.
    </p>
  ),
  sections: [
    {
      id: "when", title: "When to calibrate",
      body: (
        <ul>
          <li>You check work from a known, recurring set of writers (staff, contributors, agency clients).</li>
          <li>A writer&apos;s genuine work scores <code>mixed</code> or <code>likely_ai</code> uncalibrated.</li>
          <li>You want to spot a change in how someone writes, not a population-level guess.</li>
        </ul>
      ),
    },
    {
      id: "baseline", title: "1. Build a baseline",
      body: (
        <>
          <p>Calibration uses a voice profile. Create one from writing you&apos;re confident is the person&apos;s own, ideally from before they had AI tools in their workflow. The response includes their <code>baseline</code>:</p>
          <Code className="my-6" id="c-voice" tabs={[{ label: "Voice (excerpt)", lang: "json", code: json({ id: "voice_3m9qa2", object: "voice", name: "Priya, research notes", status: "ready", samples: 8, words: 9840, baseline: { ai_likelihood_mean: 0.41 } }) }]} />
          <p>A mean of 0.41 tells you a generic detector already finds this writer somewhat &ldquo;AI-like&rdquo;. That&apos;s the false positive calibration removes.</p>
        </>
      ),
    },
    {
      id: "detect", title: "2. Detect with calibrate_to",
      body: (
        <Code className="my-6" id="c-detect" tabs={[
          { label: "cURL", lang: "bash", code: `curl -X POST ${base}/detect \\
  -H "Authorization: Bearer $API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{ "text": "…", "calibrate_to": "voice_3m9qa2", "explain": true }'` },
        ]} />
      ),
    },
    {
      id: "interpret", title: "3. Interpret relative scores",
      body: (
        <>
          <p>Calibrated scores take out how AI-like this writer&apos;s own work already reads. The response keeps the uncalibrated score in <code>ai_likelihood</code> and adds the calibrated one in <code>calibrated</code> (and <code>calibrated_likelihood</code> on each sentence). The same text, both ways:</p>
          <DocTable head={["", "Field", "Score", "verdict", "Reading"]} rows={[
            ["Uncalibrated", <F key="u">ai_likelihood</F>, "0.62", <F key="a">mixed</F>, "Formal register looks AI-like to a population model."],
            ["Calibrated to voice_3m9qa2", <F key="c">calibrated.ai_likelihood</F>, "0.29", <F key="b">likely_human</F>, "Within this writer's usual range."],
          ]} />
          <p>Writers whose own samples average below 0.15 aren&apos;t shifted: for them the calibrated score equals the uncalibrated one.</p>
          <p>Look at the reasons too. If a calibrated score is high, the <code>sentences</code> and <code>structure</code> arrays show what changed, for example an <code>announced_thesis</code> and <code>restated_close</code> the writer never uses.</p>
        </>
      ),
    },
    {
      id: "maintain", title: "Keeping baselines fresh",
      body: (
        <>
          <ul>
            <li>Rebuild the voice when a writer&apos;s role or format changes (from long reports to short posts, say).</li>
            <li>Never add text you&apos;re trying to evaluate to the baseline.</li>
            <li>Calibration costs the same as a normal detection.</li>
          </ul>
          <Warning>Calibration reduces false positives; it doesn&apos;t turn a score into proof. The rules in <Link href="/docs/concepts/detection-signals#signals-not-verdicts">Signals, not verdicts</Link> still apply.</Warning>
        </>
      ),
    },
  ],
};
