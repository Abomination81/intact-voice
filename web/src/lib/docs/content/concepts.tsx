import Link from "next/link";
import { Code } from "@/components/code/Code";
import { Callout, DocTable, F, Note, Source, Tip, Warning } from "@/components/docs/Blocks";
import { getEndpoint } from "@/lib/api";
import { fidelityFailed, rewriteResult } from "@/lib/api-examples";
import type { DocContent } from "../types";

const json = (v: unknown) => JSON.stringify(v, null, 2);
const voice = getEndpoint("voices-get")!;

export const voices: DocContent = {
  href: "/docs/concepts/voices",
  keywords: "voice profile samples style traits baseline writer persona",
  intro: (
    <p>
      A voice is a reusable profile of how one person writes, learned from 2 to 50 of their own pieces (at least 1,200 words in total). Pass its id as
      <code> voice_id</code> on a rewrite and the output follows that person&apos;s habits instead of a generic &ldquo;professional&rdquo; register.
    </p>
  ),
  sections: [
    {
      id: "what-a-voice-measures", title: "What a voice measures",
      body: (
        <>
          <p>We measure habits a careful reader notices, not topics. The <code>traits</code> object exposes the main ones:</p>
          <DocTable head={["Trait", "Example value", "What it captures"]} rows={[
            [<F key="a">sentence_length_sd</F>, "9.4", "How much sentence length varies. People vary a lot; models tend to be uniform."],
            [<F key="b">uses_em_dash</F>, "false", "Punctuation habits, including ones the writer never uses."],
            [<F key="c">numbered_steps</F>, "true", "Whether instructions become lists or stay as prose."],
            [<F key="d">endings</F>, "status_update", "How pieces close: a question, a call to act, a plain status update."],
          ]} />
          <p>The profile also stores a <code>baseline</code>: how the Detect API scores the writer&apos;s own samples. That&apos;s what makes <Link href="/docs/guides/calibrating-detection">calibrated detection</Link> possible. Every trait is listed with its meaning on <Link href="/docs/api/voices-get">Retrieve a voice</Link>.</p>
          <Code className="my-6" id="voice-res" tabs={[{ label: "Voice object", lang: "json", code: json(voice.example.response) }]} />
        </>
      ),
    },
    {
      id: "choosing-samples", title: "Choosing good samples",
      body: (
        <>
          <ul>
            <li><strong>Same person, unedited.</strong> Avoid pieces that went through heavy editing or an AI tool; you&apos;d be teaching the voice the editor&apos;s habits.</li>
            <li><strong>2 to 50 samples, at least 1,200 words in total.</strong> Up to 25,000 words across all samples.</li>
            <li><strong>Variety over volume.</strong> Ten pieces on different subjects teach more than forty on one. The cap is 50 samples because past that a profile tends to fit what you wrote about rather than how you write.</li>
            <li><strong>Match where you&apos;ll publish.</strong> Five LinkedIn posts teach LinkedIn habits. Use <code>platforms</code> to label where the samples came from.</li>
            <li><strong>Vary the topics.</strong> Different subjects let us separate style from subject matter.</li>
          </ul>
          <Note title="Samples are for style only">The voice steers style, not content. The fact check compares the rewrite with the draft you sent, so a number that isn&apos;t in your draft is flagged in code, and the model review flags other facts or claims that aren&apos;t in it.</Note>
        </>
      ),
    },
    {
      id: "using-a-voice", title: "Using a voice",
      body: (
        <>
          <p>Pass <code>voice_id</code> on <Link href="/docs/api/rewrite">POST /rewrite</Link>. Without it, rewrites use a neutral house voice: plain, specific and free of stock phrasing, but nobody&apos;s in particular.</p>
          <p>You can also pass a voice to <Link href="/docs/api/detect">POST /detect</Link> as <code>calibrate_to</code>, which scores text relative to that writer&apos;s baseline.</p>
        </>
      ),
    },
    {
      id: "limits", title: "Limits and lifecycle",
      body: (
        <ul>
          <li>Voices aren&apos;t billed. Basic API includes 3 voices, Pro API 15, Ultra API unlimited.</li>
          <li>Your samples are used to build the profile and then deleted; they are never stored with the voice. The profile keeps style measurements, a detector baseline and a style card that quotes 5–8 short sentences from your samples.</li>
          <li>Voices are immutable. To update one, create a new voice with the extra samples and switch ids; old ids keep working until you delete them.</li>
          <li>Deleting a voice clears its traits, style card and baseline (and cancels a build that hasn&apos;t started); the name, counts and dates stay as a deleted record. See <Link href="/docs/security">Security & data retention</Link>.</li>
        </ul>
      ),
    },
  ],
};

export const fidelity: DocContent = {
  href: "/docs/concepts/fidelity",
  keywords: "fact check numbers units names links fail closed strict standard 422 fidelity_failed 14 days 14 weeks preserve",
  intro: (
    <>
      <p>
        Rewriting tools change facts. When we ran one of our drafts through another humanizer, it changed 4 facts. A change like{" "}
        <strong>&ldquo;14 days&rdquo;</strong> becoming <strong>&ldquo;14 weeks&rdquo;</strong> in a support policy is easy to miss in a skim.
      </p>
      <p>
        Every rewrite here extracts the protected facts from your source, finds them in the output and compares them in code, and a model
        review then compares the meaning sentence by sentence. With <code>fidelity: &quot;strict&quot;</code> (the default) a changed fact
        makes the job <strong>fail closed</strong>: you get an error, not a confident-sounding wrong answer.
      </p>
      <Source>Our test, Oct 2026: 1 draft, 4 facts changed by the other tool.</Source>
    </>
  ),
  sections: [
    {
      id: "what-is-checked", title: "What gets checked",
      body: (
        <>
          <p>Checked in code, every time, and listed one by one in <code>fidelity.checks</code> with a <code>status</code> of <code>kept</code>, <code>changed</code> or <code>missing</code>:</p>
          <DocTable head={["Check", "Examples", "Rule"]} rows={[
            [<F key="a">number_unit</F>, "14 days, $49, 3.5%, 2,000 words, twelve", "Value and unit must match. 14 days ≠ 2 weeks: we don't let the model convert units. A number in the rewrite that isn't in the source is also flagged."],
            [<F key="b">date</F>, "August 2, 2026, March 2026", "Dates written with a month name must match."],
            [<F key="d">link</F>, "https://example.com/returns, example.io/docs", "Same address. Compared without the scheme, www, a trailing slash or letter case."],
            [<F key="f">preserve</F>, "your preserve list", "Each string must appear verbatim in the output."],
          ]} />
          <p>Checked by the model review (a second vote confirms each finding): names, quotes, qualifiers such as &ldquo;only&rdquo; or &ldquo;may&rdquo;, conditions, negations and claims that were added or dropped. These appear in <code>changed_facts</code> with <code>type: &quot;claim&quot;</code> and a plain-language <code>explanation</code>. <code>fidelity.review</code> says whether the review completed and how many changes it confirmed.</p>
        </>
      ),
    },
    {
      id: "strict-vs-standard", title: "Strict and standard modes",
      body: (
        <>
          <DocTable head={["fidelity", "If a fact changes", "Billed"]} rows={[
            [<F key="s">strict</F>, <>The job fails with <code>fidelity_failed</code> (HTTP 422 on a synchronous request; on an async job, the job&apos;s <code>error</code>). No text is returned.</>, "No"],
            [<F key="t">standard</F>, <>Text is returned with <code>fidelity.status: &quot;warn&quot;</code> and the changed facts listed.</>, "Yes"],
          ]} />
          <p><code>strict</code> is the default and the right choice for anything published without a human reading every line. Use <code>standard</code> when an editor reviews the diff anyway and you&apos;d rather fix one fact than re-run.</p>
        </>
      ),
    },
    {
      id: "fail-closed-example", title: "Fail closed: the 14 days example",
      body: (
        <>
          <p>Here is what the &ldquo;14 days → 14 weeks&rdquo; change looks like when it happens inside a strict rewrite:</p>
          <Code className="my-6" id="fid-422" tabs={[{ label: "422 Unprocessable Content", lang: "json", code: json(fidelityFailed) }]} />
          <p>The right response is to retry once (a fresh generation usually keeps the fact), then route the draft to a person. Don&apos;t loosen to <code>standard</code> automatically.</p>
        </>
      ),
    },
    {
      id: "fidelity-report", title: "Reading the fidelity report",
      body: (
        <>
          <p>Successful rewrites list every check performed, so you can show reviewers what was verified. The same counts are in <code>summary.facts_checked</code>, <code>facts_kept</code> and <code>facts_changed</code>; add <code>include: [&quot;spans&quot;]</code> for each fact&apos;s position in your text and in the rewrite.</p>
          <Code className="my-6" id="fid-pass" tabs={[{ label: "fidelity", lang: "json", code: json({
            ...rewriteResult.fidelity,
            checks: [
              ...rewriteResult.fidelity.checks,
              { type: "link", source: "https://example.com/returns", output: "https://example.com/returns", ok: true, status: "kept" },
            ],
          }) }]} />
        </>
      ),
    },
    {
      id: "preserve", title: "Protecting extra strings",
      body: (
        <>
          <p>Some things aren&apos;t facts we can detect but still mustn&apos;t change: a legal sentence, a product tagline, a price written in words. Add them to <code>preserve</code>:</p>
          <Code className="my-6" id="fid-preserve" tabs={[{ label: "Request body", lang: "json", code: json({ text: "…", fidelity: "strict", preserve: ["Terms apply.", "Pro plan", "free for 30 days"] }) }]} />
        </>
      ),
    },
    {
      id: "limits", title: "What fidelity checks don't do",
      body: (
        <Warning>
          Fidelity checks compare the output with the source; they don&apos;t check that the source is true. Qualitative wording
          (&ldquo;most&rdquo; vs &ldquo;many&rdquo;) is judged by the model review rather than in code, and a review can miss a subtle change, so read rewrites of sensitive claims before publishing.
        </Warning>
      ),
    },
  ],
};

export const detectionSignals: DocContent = {
  href: "/docs/concepts/detection-signals",
  keywords: "ai detection score likelihood verdict confidence signals structure calibration false positives non-native",
  intro: (
    <p>
      The Detect API estimates how likely a text is to be AI-generated with three open-source detectors we run ourselves (MELD, Vanguard and
      desklib), document and sentence by sentence. Alongside the scores it names the writing patterns it recognises in each sentence and in the
      document&apos;s structure, with a plain reason for each, so a person can see what a reader would notice. The named patterns explain; they
      don&apos;t feed the score, and a high-scoring sentence can have none.
    </p>
  ),
  sections: [
    {
      id: "signals-not-verdicts", title: "Signals, not verdicts",
      body: (
        <>
          <Callout type="danger" title="Don't use a score as proof">
            <p>Detectors are wrong in predictable ways. Perplexity-based detectors flagged 61% of essays by non-native English writers as AI, and &ldquo;extremely minor&rdquo; AI polishing got 43–65% of human texts flagged by leading detectors.</p>
            <p>Never make a decision about a person (hiring, grading, moderation, payment) on a score alone.</p>
          </Callout>
          <Source>Liang et al., 2023; Saha &amp; Feizi, APT-Eval 2025.</Source>
          <p>That&apos;s why <code>verdict</code> has a <code>mixed</code> band, why <code>confidence</code> is explicit, and why the per-detector scores and named patterns come with every detection.</p>
        </>
      ),
    },
    {
      id: "response", title: "What a detection contains",
      body: (
        <DocTable head={["Field", "Meaning"]} rows={[
          [<F key="a">ai_likelihood</F>, "0 to 1 for the whole document, combined from the three detectors."],
          [<F key="g">detectors</F>, "Each detector's own score (meld, vanguard, desklib), 0 to 1."],
          [<F key="b">verdict</F>, <>A banding of the score: <code>likely_human</code> below 0.35, <code>mixed</code> 0.35 to 0.70, <code>likely_ai</code> above 0.70.</>],
          [<F key="c">confidence</F>, <><code>low</code>, <code>medium</code> or <code>high</code>, set by length (below).</>],
          [<F key="d">sentences[]</F>, <>Each sentence with its offsets, its own score, the ids of the patterns found in it and, with <code>explain</code>, each pattern&apos;s label and reason.</>],
          [<F key="e">structure[]</F>, "Document-level patterns, present or absent, with the words that show them."],
          [<F key="h">calibrated</F>, <>With <code>calibrate_to</code>: the score relative to a writer&apos;s own baseline.</>],
          [<F key="i">usage</F>, <><code>words_billed</code> (words scanned) and <code>allowance_words</code> (1 per 5 scanned, rounded up).</>],
        ]} />
      ),
    },
    {
      id: "sentence-signals", title: "Sentence signals",
      body: (
        <>
          <DocTable head={["Signal", "What fires it"]} rows={[
            [<F key="a">stock_opener</F>, "“In today's fast-paced world…”, “In the ever-evolving landscape of…”"],
            [<F key="b">inflation_frame</F>, "“more than just”, “plays a pivotal role”: inflating importance instead of stating the thing."],
            [<F key="g">not_x_but_y</F>, "“It isn't just X, it's Y”: negate-then-reframe constructions."],
            [<F key="c">trailing_ing_clause</F>, "“…, highlighting the importance of…”. GPT-4o uses these at 5.3× the human rate."],
            [<F key="d">vocabulary_tell</F>, "Words models overuse: “delves” appeared at 28× its expected rate in 2024 PubMed abstracts."],
            [<F key="h">hedge_cluster</F>, "Stacked impersonal hedges and connectors: “notably”, “ultimately”, “it's worth noting”."],
            [<F key="i">hook_formula</F>, "Templated hooks and reveals: “Here's the thing”, “The result?”"],
            [<F key="e">uniform_rhythm</F>, "Consecutive sentences of near-identical length and shape."],
            [<F key="f">triplet_list</F>, "Habitual three-item lists, especially of abstract nouns."],
            [<F key="j">formatting_tell</F>, "Emoji bullets, bold labels or dashes used as decoration."],
          ]} />
          <Source>Reinhart et al., PNAS 2025; Kobak et al., Science Advances 2025.</Source>
        </>
      ),
    },
    {
      id: "structure", title: "Structural features",
      body: (
        <>
          <p>In published research, structure is among the strongest evidence, and it survives paraphrasing: on B2B blog posts, structure alone separates AI from human writing at <strong>97.0 macro-F1</strong>, and still <strong>96.1</strong> after the AI rewords its own posts. Detect reports these features in <code>structure[]</code> next to the score; they don&apos;t change <code>ai_likelihood</code>.</p>
          <DocTable head={["Feature", "AI posts", "Human posts"]} rows={[
            [<F key="a">no_reader_action</F>, "97%", "38%"],
            [<F key="b">announced_thesis</F>, "93%", "51%"],
            [<F key="c">summary_section</F>, "88%", "27%"],
            [<F key="d">restated_close</F>, "77%", "12%"],
            [<F key="e">old_vs_new_frame</F>, "76%", "26%"],
          ]} />
          <Source>SlopShape v3, arXiv 2609.15369, Sept 2026; Sitefire / SlopShape.</Source>
          <p>Word-level methods are fragile by comparison: one paraphrase pass cut DetectGPT from 70.3% to 4.6% detection at a 1% false-positive rate, and cut a text watermark from 66.5% to 1.5%.</p>
          <Source>Krishna et al., NeurIPS 2023; DAMAGE authors&apos; test.</Source>
        </>
      ),
    },
    {
      id: "confidence", title: "Confidence and length",
      body: (
        <>
          <DocTable head={["Words", "confidence", "Advice"]} rows={[
            ["40–149", <F key="a">low</F>, "Show the reasons, not the number. A tweet can't carry enough evidence."],
            ["150–599", <F key="b">medium</F>, "Useful for triage and comparisons (before vs after a rewrite)."],
            ["600+", <F key="c">high</F>, "Structural features are fully in play."],
          ]} />
          <p>Below 40 words the API returns <code>400 text_too_short</code>.</p>
        </>
      ),
    },
    {
      id: "calibration", title: "Calibration",
      body: (
        <>
          <p>Some people write in ways population-level detectors misread: very formal, very consistent, or in a second language. Pass <code>calibrate_to</code> with a voice id (Pro API and Ultra API) and the response adds a <code>calibrated</code> score, and a <code>calibrated_likelihood</code> per sentence, with the writer&apos;s own baseline taken out. The main <code>ai_likelihood</code> is unchanged, and writers whose own samples score below 0.15 aren&apos;t shifted.</p>
          <Tip>Per-author fine-tuning cut a leading detector&apos;s flag rate from 97% to 3% in one study. Calibration is the same idea applied at scoring time. <Link href="/docs/guides/calibrating-detection">Read the guide.</Link></Tip>
          <Source>Chakrabarty et al., 2025.</Source>
        </>
      ),
    },
  ],
};

export const platforms: DocContent = {
  href: "/docs/concepts/platforms",
  keywords: "blog x twitter thread linkedin email newsletter preset format length hashtags",
  intro: <p>The <code>platform</code> parameter tells the rewrite where the text will be published. It sets heading rules, splits threads into posts and steers the rewriting model toward that kind of post. It doesn&apos;t enforce character limits, add hashtags or write subject lines, and it never changes facts.</p>,
  sections: [
    {
      id: "presets", title: "Presets at a glance",
      body: (
        <>
          <DocTable head={["platform", "Headings", "Output", "Notes"]} rows={[
            [<F key="a">blog</F>, "Kept on posts of 400+ words; shorter posts keep the title and lose sub-headings", "text", "Written as a blog post."],
            [<F key="b">x</F>, "Removed", "text", "Written as an X post. Length isn't enforced: keep the source short."],
            [<F key="c">thread</F>, "Removed", <>text and <code>posts[]</code></>, <>The rewrite is split into <code>posts</code> at lines containing only <code>---</code>. With <code>light</code> strength the model is asked for posts of at most 280 characters separated that way; this isn&apos;t enforced. <code>standard</code> and <code>deep</code> may return a single post.</>],
            [<F key="d">linkedin</F>, "Removed", "text", "Written as a LinkedIn post."],
            [<F key="e">email</F>, "Removed", "text", "Written as an email body. No subject line or sign-off is added."],
            [<F key="f">generic</F>, "Kept on 400+ words, as for blog", "text", "The default."],
          ]} />
          <p>On every platform the same clean-up runs: bold, emoji bullets, dashes inside sentences and semicolons are removed, hashtags are not added, and sentences that only announce, recap or ask readers to comment are dropped. <code>settings.platform</code> in the result says which preset ran.</p>
        </>
      ),
    },
    {
      id: "linkedin", title: "LinkedIn",
      body: (
        <>
          <p>LinkedIn launched a &ldquo;seems like AI slop&rdquo; report on 30 July 2026 and says flagged posts get about 40% fewer views. Every rewrite, on any platform, removes emoji bullets and closing questions that only ask readers to comment; the <code>linkedin</code> preset also drops headings.</p>
          <Source>LinkedIn, via TechCrunch.</Source>
        </>
      ),
    },
    {
      id: "threads", title: "Threads",
      body: (
        <>
          <p>Threads return an extra <code>posts</code> array alongside <code>text</code>. Fidelity checks run across the whole thread, so a fact can move between posts but not change.</p>
          <Code className="my-6" id="plat-thread" tabs={[{ label: "Response (excerpt)", lang: "json", code: json({ text: "…", posts: ["Most blog posts go wrong before anyone writes a word.", "The writer gets a topic and nothing else. Here's what we send instead: …"], fidelity: { status: "pass" } }) }]} />
        </>
      ),
    },
    {
      id: "choosing", title: "Choosing a preset",
      body: <p>Use the preset for where the text will be read, and a voice built from samples published there. A blog voice with the <code>x</code> preset works, but a voice built from the person&apos;s actual posts works better.</p>,
    },
  ],
};
