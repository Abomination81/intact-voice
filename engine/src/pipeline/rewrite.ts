/**
 * Rewrite pipeline.
 *   sweep    deterministic: bold, dashes, semicolons, emoji, plain words
 *   reshape  Luna, facts locked (strict-rewrite with a reshape recipe): 9th grade, punctuation, AI structure, platform, voice
 *   split    ~150-word prose pieces; headings, code, tables stay fixed
 *   humanize 12B humanizer, N rewrites per piece (+ retry rounds for pieces still reading as AI)
 *   filter   profanity, length, loops, truncation, formatting, grade, fast fact check
 *   score    MELD + Vanguard + desklib on every surviving candidate
 *   select   lowest worst-case detector score, voice distance tie-break, Luna quality vote on the top two
 *   post     tidy spacing, mechanical fixes, source casing of common nouns, re-assemble with fixed blocks, platform formatting
 *   verify   deterministic fact checks + Luna claim review against the source; one find/replace repair
 *   detect   Detect on source and output for the before/after signals
 */
import { countWords, type Rewrite, type RewriteRequest, type TraceStage, type VoiceTraits } from "contract";
import { sweep } from "../text/sweep.ts";
import { parseBlocks, layout, assemble } from "../text/blocks.ts";
import { candidateRejections } from "../text/filters.ts";
import { compareFacts, type FactCheck } from "../text/facts.ts";
import { tidy, mechanical, limitExclamations, keepParagraphs, keepSourceCase } from "../text/post.ts";
import { wordDiff } from "../text/diff.ts";
import { stripFraming, headingPolicy } from "../text/framing.ts";
import { layoutVariants, sameWords } from "../text/layouts.ts";
import { readingGrade } from "../text/readability.ts";
import { rewriteMany } from "../workers/humanize.ts";
import { score, type ScoreResult } from "../workers/detect.ts";
import { worstRelative, worstP, overTarget, DETECTOR_TARGETS } from "../calibration.ts";
import { newBudget, pieceReview, repairEdits, repairWriting, applyEdits, reviewMaterial, reviewWriting, confirmMaterial, confirmPieceFlags, type ModelBudget, type StyleCard, type ReviewIssue } from "../luna.ts";
import { applyCopyEdits } from "./copyedit.ts";
import { reshape as reshapeLocked } from "./reshape.ts";
import { polish } from "./polish.ts";
import { assertRewriteImprovement, assertRewriteReadability, assertPublishable, rewriteReadabilityIssues } from "./quality.ts";
import { replan, skeleton, rhythm, templatedShare, SKELETON_LIMITS } from "./replan.ts";
import { buildDetection, newId, rendered } from "./detect.ts";
import { voiceMatch, cardText } from "./voice.ts";
import { checkView, changedFromCheck, changedFromAdded, signalSummary, wantsDiff, withSummary } from "./shape.ts";
import { diagnostics, withRewriteDiagnostics } from "./diagnostics.ts";
import { currentJob } from "../jobs/durable.ts";

export const REWRITE_MODEL = "rewrite-2026-10";

/**
 * Restore the breadth used by the pre-launch v6 benchmark. Later rounds use smaller batches; whole-document retries
 * keep the larger pool because individual piece scores do not predict the score of the assembled document reliably.
 */
const STRENGTH = {
  light: { humanize: false, n: 0, rounds: 0, docPasses: 0 },
  standard: { humanize: true, n: 4, rounds: 2, docPasses: 2 },
  deep: { humanize: true, n: 6, rounds: 3, docPasses: 3 },
} as const;
/** Whole-document check: MELD scores a text by its hottest quarter of tokens, so hot sentences must stay well under that. */
const HOT_SENTENCE_P = 0.5;
const MAX_HOT_SHARE = 0.15;
/** Candidates are ranked by worstRelative(): the worst detector's distance from its human-calibrated target. 0 = on target. */
const TARGET_LOGIT = 0;

export type VoiceInput = { id: string; traits: VoiceTraits; style_card: StyleCard };
export type StageEvent = { stage: TraceStage["stage"]; done?: number; total?: number; note?: string };
export type RewriteContext = { onStage?: (e: StageEvent) => void | Promise<void>; budget?: InstanceType<typeof ModelBudget>; voice?: VoiceInput | null };
export type DebugCandidate = { piece: number; round: number; text: string; rejections: string[]; facts_failed: string[]; worst_p?: number; vote?: number; material?: string[]; picked?: boolean };
export type RewriteOutcome = { result: Rewrite; failed: boolean; luna_usd: number; debug?: { final_text?: string; pieces: string[]; candidates: DebugCandidate[] } };

function reshapeInstructions(req: RewriteRequest, voice?: VoiceInput | null): string {
  const lines = [
    "Reshape this draft before a separate style pass. Every fact, number, name, link, condition and qualification must survive.",
    "Vocabulary: about a 9th-grade reading level. Short common words. Replace jargon and abstract nouns with plain verbs.",
    "Punctuation: no em dashes or en dashes inside sentences, no semicolons, no bold or italics, no emoji, no hashtags.",
    "Lists: turn bullet and numbered lists into ordinary sentences and paragraphs. Write out parenthetical lists and slash-separated lists (\"strategy / logo / color\") as plain sentences too.",
    "Paragraphs: do not keep the draft's even blocks of one tidy idea each. Break paragraphs the way people do: let some run long, leave a one- or two-sentence paragraph where a point should stand alone, and merge paragraphs that continue one thought. Keep the sentence order.",
    "Structure: delete any sentence that announces what the piece will cover; delete summary, recap, 'key takeaways' and 'in conclusion' sections; delete a closing paragraph that only restates the opening. Remove stock openers (\"In today's fast-paced world\"), hype words and \"it's not X, it's Y\" frames. Never delete a sentence that carries a fact stated nowhere else.",
    req.strength === "light" ? "Strength light: change wording only. Keep paragraph order and length close to the source." :
      req.strength === "deep" ? "Strength deep: you may reorder the argument. Lead with the most concrete supported fact. End on a consequence, caveat or next step that the source supports." :
        "Strength standard: tighten and reorder sentences inside sections where it helps; keep the section order.",
    ["x", "linkedin", "email"].includes(req.platform) ? "Headings: none; this platform is plain prose." : "Headings: keep existing headings as short sentence-case lines starting with #.",
    req.platform === "thread" ? "Thread: split into self-contained posts of at most 280 characters, separated by a line containing only ---." : "",
    voice ? "Write toward this writer's measured habits:\n" + cardText(voice.style_card, voice.traits) : "Voice: plain, direct and specific. No marketing tone.",
    "Do not add facts, numbers, examples, anecdotes or claims. missingEvidence must be an empty array.",
  ];
  return lines.filter(Boolean).join("\n");
}

function formattingIssues(_o: string, c: string): string[] {
  const out: string[] = [];
  if (/^\s*(?:[-*•+]|\d{1,2}[.)])\s+/m.test(c)) out.push("Lists must be prose.");
  if (/\*\*[^*]+\*\*|__[^_]+__/.test(c)) out.push("No bold.");
  if (/[^\s-]\s*[—–]\s*[^\s-]/.test(c)) out.push("No dashes inside sentences.");
  if (/;/.test(c)) out.push("No semicolons.");
  return out;
}

type Candidate = { piece: number; round: number; text: string; rejections: string[]; facts: ReturnType<typeof compareFacts>; doc?: ScoreResult["doc"]; worst?: number; voice?: number; grade?: number; vote?: number; material?: string[]; repaired?: boolean };

export async function rewrite(raw: RewriteRequest, ctx: RewriteContext = {}): Promise<RewriteOutcome> {
  const budget = ctx.budget ?? newBudget();
  return withRewriteDiagnostics({ job_id: currentJob()?.jobId ?? null, strength: raw.strength, platform: raw.platform, fidelity: raw.fidelity, words: countWords(raw.text), model: REWRITE_MODEL }, async () => {
    try { return await runPipeline(raw, { ...ctx, budget }); }
    finally { diagnostics()?.record("usage", { luna_usd: budget.accountedUsd, model_calls: budget.calls.length,
      uncertain_calls: budget.calls.filter((c: { status: string }) => c.status !== "reported_usage").length }, true); }
  });
}

async function runPipeline(raw: RewriteRequest, ctx: RewriteContext): Promise<RewriteOutcome> {
  const req = raw;
  const t0 = Date.now();
  const budget = ctx.budget ?? newBudget();
  const trace: TraceStage[] = [];
  const voice = ctx.voice ?? null;
  const emit = async (e: StageEvent) => { await ctx.onStage?.(e); };
  async function stage<T>(name: TraceStage["stage"], fn: () => Promise<T>, counts?: (r: T) => Record<string, number>, notes?: (r: T) => string[]): Promise<T> {
    const log = diagnostics();
    if (log) { log.stage = name; log.record("stage.started"); }
    await emit({ stage: name });
    const s = Date.now();
    const r = await fn();
    log?.record("stage.completed", { ms: Date.now() - s, counts: counts?.(r) ?? {} });
    trace.push({ stage: name, ms: Date.now() - s, ...(counts ? { counts: counts(r) } : {}), ...(notes ? { notes: notes(r) } : {}) });
    return r;
  }
  const source = req.text.replace(/\r\n/g, "\n").trim();
  diagnostics()?.snapshot("source", source);
  const preserve = req.preserve ?? [];
  const cfg = STRENGTH[req.strength];

  // 1. sweep
  const swept = await stage("sweep", async () => sweep(source), (r) => ({ bold: r.report.bold, dashes: r.report.dashes, semicolons: r.report.semicolons, emoji: r.report.emoji, word_swaps: r.report.swaps.length }));

  // 1b. framing: headings policy and fact-free roadmap / recap / engagement / label sentences
  const framed = await stage("sweep", async () => {
    const h = headingPolicy(swept.text, req.platform);
    const f = stripFraming(h.text);
    return { text: f.text, removed: f.removed, headings: h.dropped };
  }, (r) => ({ headings_dropped: r.headings, framing_removed: r.removed.length }), (r) => r.removed.map((x) => `${x.kind}: ${x.text.slice(0, 80)}`));

  // 2a. replan (standard and deep): rewrite from the facts with a human plan, so the AI draft's skeleton is gone.
  const replanned = cfg.humanize ? await stage("replan", async () => {
    try { return await replan(budget, framed.text, req.platform, voice ? cardText(voice.style_card, voice.traits) : null); }
    catch (e) { return { text: framed.text, status: "kept" as const, sheet: null, skeleton: null, attempts: 0, reason: "error: " + (e as Error).message, missing: [], structure: "weak" as const }; }
  }, (r) => ({ replanned: r.status === "replanned" ? 1 : 0, attempts: r.attempts, facts: r.sheet?.facts.length ?? 0, ...(r.skeleton ? { fact_order_pct: Math.round(r.skeleton.factOrder * 100), same_place_pct: Math.round(r.skeleton.samePlace * 100) } : {}) }),
    (r) => [r.status === "replanned" ? `rewritten from ${r.sheet?.facts.length} facts as a ${r.sheet?.genre}${r.reason ? " (" + r.reason + ")" : ""}` : "kept the draft's plan: " + r.reason]) : null;

  // 2b. reshape (Luna, values locked, material review): light strength, or when replan could not cover every fact.
  const reshaped = replanned?.status === "replanned"
    ? { text: sweep(replanned.text).text, status: "reshaped" as const, minor: [] as ReviewIssue[] } // same punctuation rules as the source got
    : await stage("reshape", async () => {
    try { return await reshapeLocked(budget, framed.text, reshapeInstructions(req, voice), preserve.filter((p) => framed.text.includes(p))); }
    catch (e) { return { text: framed.text, status: "kept" as const, reason: "error: " + (e as Error).message, minor: [] as ReviewIssue[] }; }
  }, (r) => ({ reshaped: r.status === "reshaped" ? 1 : 0, minor_differences: r.minor.length }), (r) => [r.status === "reshaped" ? "reshaped with values locked; no material change" : "kept the swept draft: " + r.reason]);
  const names: string[] = [];
  diagnostics()?.snapshot("generation.seed", reshaped.text);

  let assembled = reshaped.text;
  let candidatesTotal = 0;
  const debugCands: Candidate[] = [];
  let debugPieces: string[] = [];
  if (cfg.humanize) {
    // 3. split
    const lay = await stage("split", async () => layout(parseBlocks(reshaped.text), 150), (l) => ({ pieces: l.pieces.length, fixed_blocks: l.items.filter((i) => "fixed" in i).length }));
    const best = new Map<number, Candidate[]>(); // piece -> ranked passing candidates
    const accepted = new Map<number, Candidate>(); // piece -> best candidate Luna accepted (quality >= 4, no material change)
    const writingRepairAttempts = new Map<number, number>();
    const writingRepairTried = new Set<Candidate>();
    // Among rewrites already at or under the detector target, quality decides (any of them passes the detectors, so
    // pick the one a person would rather publish); otherwise the lower detector score wins.
    const under = (c: Candidate) => (c.worst ?? 99) <= TARGET_LOGIT;
    const preferred = (a: Candidate, b: Candidate) =>
      under(a) && under(b) ? (a.vote ?? 0) > (b.vote ?? 0) || ((a.vote ?? 0) === (b.vote ?? 0) && rank(a) < rank(b)) : rank(a) < rank(b);
    const rank = (c: Candidate) => (c.worst ?? 99) + (voice ? (1 - (c.voice ?? 0)) * 1.0 : 0) + Math.max(0, (c.grade ?? 0) - 9) * 0.15;
    let pending = lay.pieces.map((p) => p.index);
    for (let round = 0; round <= cfg.rounds && pending.length; round++) {
      const n = round === 0 ? cfg.n : Math.max(2, Math.ceil(cfg.n / 2));
      // Later rounds also run a second pass over the best accepted rewrite so far.
      const jobs = pending.flatMap((pi) => [{ pi, text: lay.pieces[pi].text }, ...(round > 0 && accepted.get(pi) ? [{ pi, text: accepted.get(pi)!.text }] : [])]);
      const outs = await stage("humanize", () => rewriteMany(jobs.map((j) => j.text), n, (done, total) => { void emit({ stage: "humanize", done, total }); }),
        (o) => ({ round, pieces: pending.length, rewrites: o.flat().length }));
      const cands = await stage("filter", async () => {
        const list: Candidate[] = [];
        jobs.forEach((j, k) => outs[k].forEach((c) => {
          const src = lay.pieces[j.pi].text;
          const text = keepParagraphs(mechanical(tidy(limitExclamations(c.text, (src.match(/!/g) ?? []).length + 1))).text, src);
          const rejections = [...candidateRejections(src, text, c.truncated), ...rewriteReadabilityIssues(src, text)];
          const facts = compareFacts(src, text, { names: names.filter((x) => src.includes(x)), preserve: preserve.filter((x) => src.includes(x)) });
          if (!facts.ok) rejections.push("facts");
          list.push({ piece: j.pi, round, text, rejections, facts });
        }));
        return list;
      }, (l) => ({ candidates: l.length, passed: l.filter((c) => !c.rejections.length).length }),
        (l) => { const m = new Map<string, number>(); l.flatMap((c) => c.rejections.map((r) => r.split(/[ :]/)[0])).forEach((r) => m.set(r, (m.get(r) ?? 0) + 1)); return [...m].map(([r, n]) => `${r}: ${n}`); });
      candidatesTotal += cands.length;
      debugCands.push(...cands);
      diagnostics()?.snapshot("candidates.filtered", cands);
      const ok = cands.filter((c) => !c.rejections.length);
      if (ok.length) {
        await stage("score", async () => {
          const res = await score(ok.map((c) => c.text));
          ok.forEach((c, i) => {
            c.doc = res[i].doc; c.worst = worstRelative(res[i].doc); c.grade = readingGrade(c.text);
            if (voice) c.voice = voiceMatch(voice.traits, c.text).score;
          });
          return res.length;
        }, (n) => ({ scored: n }));
      }
      for (const c of ok) best.set(c.piece, [...(best.get(c.piece) ?? []), c].sort((a, b) => rank(a) - rank(b)));
      // Luna reviews the four best unreviewed candidates of each pending piece; retries go to pieces with no accepted
      // candidate at or below the target, so a low score that changed a fact never stops the search.
      await stage("select", async () => {
        const items = pending.flatMap((pi) => (best.get(pi) ?? []).filter((c) => c.vote === undefined && (under(c) || !accepted.get(pi) || rank(c) < rank(accepted.get(pi)!))).slice(0, 4)
          .map((c) => ({ c, id: `${pi}:${debugCands.indexOf(c)}`, source: lay.pieces[pi].text, candidate: c.text })));
        const verdicts = items.length ? (await pieceReview(budget, items.map(({ id, source, candidate }) => ({ id, source, candidate }))).catch(() => ({ verdicts: [] }))).verdicts : [];
        const byId = new Map(verdicts.map((v) => [v.id, v]));
        await Promise.all(items.map(async (it) => {
          const v = byId.get(it.id);
          if (v?.material.length && v.quality >= 4) v.material = await confirmPieceFlags(budget, it.source, it.candidate, v.material).catch(() => v.material);
        }));
        for (const it of items) {
          const v = byId.get(it.id);
          it.c.vote = v?.quality ?? 0; it.c.material = v ? v.material : ["not reviewed"];
          const cur = accepted.get(it.c.piece);
          const selected = it.c.vote >= 4 && !it.c.material.length && (!cur || preferred(it.c, cur));
          diagnostics()?.record("candidate.reviewed", { id: it.id, round, piece: it.c.piece, quality: it.c.vote, material_count: it.c.material.length,
            selected, reason: it.c.vote < 4 ? "writing_quality" : it.c.material.length ? "material_change" : selected ? "best_eligible" : "lower_rank" });
          if (selected) accepted.set(it.c.piece, it.c);
        }
        // A mildly rough candidate can become useful after a small edit. Never admit the original 3/5 text: edits
        // must pass writing and fact review, and their actual new detector scores decide whether to select them.
        // At most one candidate per piece/round and two per piece/run keep cost and latency bounded.
        const grammarCandidates = pending.flatMap(pi => (writingRepairAttempts.get(pi) ?? 0) >= 2 ? [] :
          (best.get(pi) ?? []).filter(c => c.vote === 3 && !c.material?.length && !writingRepairTried.has(c)
            && (!accepted.get(pi) || rank(c) < rank(accepted.get(pi)!))).slice(0, 1));
        const grammarFixed: Candidate[] = [];
        for (const c of grammarCandidates) {
          writingRepairTried.add(c); writingRepairAttempts.set(c.piece, (writingRepairAttempts.get(c.piece) ?? 0) + 1);
          const src = lay.pieces[c.piece].text;
          let text = c.text;
          let writing = await reviewWriting(budget, src, text);
          // Do not shop for a more favorable rating when two reviewers disagree about the unchanged text.
          if (writing.quality !== 3 || !writing.defects.length) continue;
          for (let attempt = 0; attempt < 2 && writing.quality < 4; attempt++) {
            const { edits } = await repairWriting(budget, src, text, writing.defects);
            const fixed = applyCopyEdits(text, edits);
            if (!fixed.applied) break;
            text = fixed.text;
            writing = await reviewWriting(budget, src, text);
          }
          if (text === c.text || writing.quality < 4) continue;
          const facts = compareFacts(src, text, { names: names.filter(x => src.includes(x)), preserve: preserve.filter(x => src.includes(x)) });
          if (!facts.ok || candidateRejections(src, text, false).length || rewriteReadabilityIssues(src, text).length) continue;
          const { verdicts } = await pieceReview(budget, [{ id: "repaired", source: src, candidate: text }]);
          const verdict = verdicts.find(v => v.id === "repaired");
          if (!verdict || verdict.quality < 4 || verdict.material.length) continue;
          grammarFixed.push({ piece: c.piece, round, text, facts, rejections: [], vote: verdict.quality, material: [], repaired: true });
        }
        if (grammarFixed.length) {
          const scores = await score(grammarFixed.map(c => c.text));
          grammarFixed.forEach((c, i) => {
            c.doc = scores[i].doc; c.worst = worstRelative(c.doc); c.grade = readingGrade(c.text);
            if (voice) c.voice = voiceMatch(voice.traits, c.text).score;
            debugCands.push(c);
            best.set(c.piece, [...(best.get(c.piece) ?? []), c].sort((a, b) => rank(a) - rank(b)));
            const cur = accepted.get(c.piece), selected = !cur || preferred(c, cur);
            if (selected) accepted.set(c.piece, c);
            diagnostics()?.record("candidate.writing_repaired", { piece: c.piece, round, quality: c.vote, selected, worst_p: worstP(c.doc!) });
          });
        }
        // Repair instead of reject: a rewrite that reads well and scores low but changed a detail gets find/replace
        // edits for exactly the flagged details, then goes through the same checks again. Saves a whole 12B round.
        const fixable = pending.filter((pi) => !accepted.get(pi) || !under(accepted.get(pi)!))
          .flatMap((pi) => (best.get(pi) ?? []).filter((c) => !c.repaired && (c.vote ?? 0) >= 4 && (c.material ?? []).length > 0 && c.material![0] !== "not reviewed"
            && (!accepted.get(pi) || rank(c) < rank(accepted.get(pi)!))).slice(0, 2));
        const repairedCands: Candidate[] = [];
        await Promise.all(fixable.map(async (c) => {
          c.repaired = true;
          const src = lay.pieces[c.piece].text;
          const { edits } = await repairEdits(budget, src, c.text, c.material!).catch(() => ({ edits: [] }));
          const fixed = applyEdits(c.text, edits);
          if (!fixed.applied) return;
          const text = mechanical(tidy(fixed.text)).text;
          const facts = compareFacts(src, text, { preserve: preserve.filter((x) => src.includes(x)) });
          if (!facts.ok || candidateRejections(src, text, false).length || rewriteReadabilityIssues(src, text).length) return;
          const still = await confirmPieceFlags(budget, src, text, c.material!).catch(() => c.material!);
          if (still.length) return;
          repairedCands.push({ piece: c.piece, round, text, rejections: [], facts, vote: c.vote, material: [], repaired: true });
        }));
        if (repairedCands.length) {
          const res = await score(repairedCands.map((c) => c.text));
          repairedCands.forEach((c, i) => {
            c.doc = res[i].doc; c.worst = worstRelative(res[i].doc); c.grade = readingGrade(c.text);
            if (voice) c.voice = voiceMatch(voice.traits, c.text).score;
            debugCands.push(c);
            best.set(c.piece, [...(best.get(c.piece) ?? []), c].sort((a, b) => rank(a) - rank(b)));
            const cur = accepted.get(c.piece);
            if (!cur || preferred(c, cur)) accepted.set(c.piece, c);
          });
        }
        return { reviewed: items.length, repaired: repairedCands.length, writing_repaired: grammarFixed.length };
      }, (r) => ({ reviewed: r.reviewed, repaired: r.repaired, writing_repaired: r.writing_repaired, accepted: accepted.size }));
      pending = lay.pieces.map((p) => p.index).filter((pi) => (accepted.get(pi)?.worst ?? 99) > TARGET_LOGIT);
    }
    const texts = lay.pieces.map((p) => accepted.get(p.index)?.text ?? p.text);
    diagnostics()?.record("selection.initial", { selected_pieces: accepted.size, fallback_pieces: lay.pieces.filter(p => !accepted.has(p.index)).map(p => p.index) });
    trace.push({ stage: "select", ms: 0, counts: { pieces: texts.length, fallback_pieces: texts.filter((x, i) => x === lay.pieces[i].text).length } });

    // Whole-document check. Pieces were scored alone, but the detectors read the whole text: MELD scores it by its
    // hottest quarter of tokens and Vanguard judges the passage as a whole, so pieces that pass alone can fail together.
    // Score the assembled text sentence by sentence on whichever detectors fail, then (1) recombine the reviewed
    // rewrites already in hand, judged by the whole document's score with each one in place, and (2) only if that is
    // not enough, write fresh rewrites of the hottest pieces and judge those in place too.
    const failing = (r: ScoreResult) => overTarget(r.doc);
    const heatOf = (r: ScoreResult, sn: NonNullable<ScoreResult["sentences"]>[number]) => {
      const f = failing(r);
      return Math.max(...(f.length ? f : (["meld"] as const)).map((d) => sn.scores[d] ?? 0));
    };
    const hotShare = (r: ScoreResult) => {
      const ss = r.sentences ?? [];
      const total = ss.reduce((a, x) => a + countWords(x.text), 0) || 1;
      return ss.filter((x) => (x.scores.meld ?? 0) >= HOT_SENTENCE_P).reduce((a, x) => a + countWords(x.text), 0) / total;
    };
    const docText = (t: string[]) => stripFraming(assemble(lay, t)).text;
    const usable = (c: Candidate) => !c.rejections.length && (c.vote ?? 0) >= 4 && !(c.material ?? ["unreviewed"]).length;
    const done = (r: ScoreResult) => hotShare(r) <= MAX_HOT_SHARE && worstRelative(r.doc) <= TARGET_LOGIT;
    /** Try alternatives for each target piece in place; keep a swap when the whole document's worst score drops. */
    const recombine = async (targets: number[], pool: (pi: number) => Candidate[], pass: number) => {
      let [cur] = await score([rendered(docText(texts))]);
      let curWorst = worstRelative(cur.doc), swaps = 0, scored = 0;
      for (const pi of targets) {
        const opts = pool(pi).filter((c) => c.text !== texts[pi]).slice(0, 6);
        if (!opts.length) continue;
        const res = await score(opts.map((o) => rendered(docText(texts.map((t, i) => (i === pi ? o.text : t))))));
        scored += res.length;
        let k = -1;
        res.forEach((r, i) => { const w = worstRelative(r.doc); if (w < curWorst - 0.2) { curWorst = w; k = i; cur = r; } });
        if (k >= 0) { texts[pi] = opts[k].text; swaps++; }
      }
      trace.push({ stage: "select", ms: 0, counts: { doc_pass: pass, recombined: swaps, scored_in_context: scored } });
      return cur;
    };
    for (let pass = 0; pass < cfg.docPasses; pass++) {
      const [cur] = await stage("score", () => score([rendered(docText(texts))], { sentences: true }), (r) => ({ doc_pass: pass, hot_share_pct: Math.round(hotShare(r[0]) * 100), failing_detectors: failing(r[0]).length }));
      if (done(cur)) break;
      const heat = new Map<number, number>();
      for (const sn of cur.sentences ?? []) {
        const h = heatOf(cur, sn);
        if (h < HOT_SENTENCE_P) continue;
        const pi = texts.findIndex((t) => t.includes(sn.text.slice(0, 40)));
        if (pi >= 0) heat.set(pi, (heat.get(pi) ?? 0) + countWords(sn.text) * h);
      }
      // Vanguard can fail a document with no single hot sentence: then every piece is a target, fallbacks first.
      const ranked = heat.size ? [...heat.entries()].sort((x, y) => y[1] - x[1]).map(([pi]) => pi)
        : lay.pieces.map((p) => p.index).sort((x, y) => Number(texts[y] === lay.pieces[y].text) - Number(texts[x] === lay.pieces[x].text));
      const targets = ranked.slice(0, 3);
      // (1) recombine what we already have
      const afterSwap = await recombine(ranked, (pi) => (best.get(pi) ?? []).filter(usable), pass);
      if (worstRelative(afterSwap.doc) <= TARGET_LOGIT) {
        const [check] = await score([rendered(docText(texts))], { sentences: true });
        if (done(check)) break;
      }
      // (2) fresh rewrites of the hottest pieces, reviewed, then judged in place
      const outs = await stage("humanize", () => rewriteMany(targets.map((pi) => lay.pieces[pi].text), cfg.n, (d, t) => { void emit({ stage: "humanize", done: d, total: t }); }), (o) => ({ doc_pass: pass, pieces: targets.length, rewrites: o.flat().length }));
      const fresh: Candidate[] = [];
      targets.forEach((pi, k) => outs[k].forEach((c) => {
        const src = lay.pieces[pi].text;
        const text = keepParagraphs(mechanical(tidy(limitExclamations(c.text, (src.match(/!/g) ?? []).length + 1))).text, src);
        const rejections = [...candidateRejections(src, text, c.truncated), ...rewriteReadabilityIssues(src, text)];
        const facts = compareFacts(src, text, { preserve: preserve.filter((x) => src.includes(x)) });
        if (!facts.ok) rejections.push("facts");
        fresh.push({ piece: pi, round: 100 + pass, text, rejections, facts });
      }));
      debugCands.push(...fresh);
      const items = fresh.filter((c) => !c.rejections.length).map((c) => ({ c, id: `${c.piece}:${debugCands.indexOf(c)}`, source: lay.pieces[c.piece].text, candidate: c.text }));
      if (items.length) {
        const verdicts = (await pieceReview(budget, items.map(({ id, source, candidate }) => ({ id, source, candidate }))).catch(() => ({ verdicts: [] }))).verdicts;
        const byId = new Map(verdicts.map((v) => [v.id, v]));
        await Promise.all(items.map(async (it) => {
          const v = byId.get(it.id);
          if (v?.material.length && v.quality >= 4) v.material = await confirmPieceFlags(budget, it.source, it.candidate, v.material).catch(() => v.material);
          it.c.vote = v?.quality ?? 0; it.c.material = v ? v.material : ["not reviewed"];
        }));
        for (const it of items) if (usable(it.c)) best.set(it.c.piece, [...(best.get(it.c.piece) ?? []), it.c]);
      }
      await recombine(targets, (pi) => fresh.filter((c) => c.piece === pi && usable(c)), pass);
    }
    assembled = docText(texts);

    // Layout search: same words, different paragraph breaks. Only when the document is still over target, and a
    // variant must beat the drafted layout clearly to replace it.
    if (cfg.docPasses > 0 && req.platform !== "thread") {
      await stage("select", async () => {
        const [base] = await score([rendered(assembled)]);
        if (worstRelative(base.doc) <= TARGET_LOGIT) return { tried: 0, name: "" };
        const vs = layoutVariants(assembled).filter((v) => sameWords(v.text, assembled));
        if (!vs.length) return { tried: 0, name: "" };
        const res = await score(vs.map((v) => rendered(v.text)));
        let bestI = -1, bestW = worstRelative(base.doc) - 0.3;
        res.forEach((r, i) => { const w = worstRelative(r.doc); if (w < bestW) { bestW = w; bestI = i; } });
        if (bestI < 0) return { tried: vs.length, name: "" };
        assembled = vs[bestI].text;
        return { tried: vs.length, name: vs[bestI].name };
      }, (r) => ({ layouts_tried: r.tried, layout_changed: r.name ? 1 : 0 }), (r) => (r.name ? [`paragraph layout: ${r.name}`] : []));
    }
    debugPieces = lay.pieces.map((p) => p.text);
    debugCands.forEach((c) => { (c as Candidate & { picked?: boolean }).picked = texts[c.piece] === c.text; });
    diagnostics()?.snapshot("selection.candidates", debugCands);
    diagnostics()?.snapshot("selection.assembled", assembled);
  }

  // post
  const posted = await stage("post", async () => polish(budget, assembled, source, { proofread: cfg.humanize, guard: cfg.humanize }),
    (r) => ({ fixes: r.fixes.length, reverted: r.reverted.length }), (r) => [...r.fixes, ...r.reverted.map((x) => "reverted " + x)]);
  let final = posted.text;
  // Pieces can read well alone yet become awkward together. Repair only the actual defects, before the final fact
  // review. The previous proofreader was limited to four-word changes and missed sentence-level grammar failures.
  let writing: Awaited<ReturnType<typeof reviewWriting>> | null = null;
  if (cfg.humanize) {
    await stage("post", async () => {
      writing = await reviewWriting(budget, source, final);
      for (let attempt = 0; writing.quality < 4 && attempt < 2; attempt++) {
        diagnostics()?.snapshot("writing.defects", writing);
        const { edits } = await repairWriting(budget, source, final, writing.defects);
        const fixed = applyCopyEdits(final, edits);
        diagnostics()?.record("writing.repair", { attempt, applied: fixed.applied, rejected: fixed.rejected });
        if (!fixed.applied) break;
        final = fixed.text;
        writing = await reviewWriting(budget, source, final);
      }
      return writing;
    }, r => ({ writing_quality: r.quality, writing_defects: r.defects.length }));
  }

  // verify
  const verify = await stage("verify", async () => {
    let det = compareFacts(framed.text, final, { names, preserve });
    let material: ReviewIssue[] = [], minor: ReviewIssue[] = [];
    let reviewed = true;
    try {
      const r = await reviewMaterial(budget, source, final, "The rewrite intentionally removed sub-headings and sentences that only announce what the piece covers, recap it, or ask readers to comment. Removing those is not a dropped fact unless the sentence states a number, date, name, price, instruction or result found nowhere else." + (replanned?.status === "replanned" ? " It is also a retelling in a different order and format (for example short notes for a notice); a different order, layout or emphasis is not a fact change." : ""));
      const flagged = r.issues.filter((i) => i.severity === "material");
      material = await confirmMaterial(budget, source, final, flagged);
      minor = [...r.issues.filter((i) => i.severity === "minor"), ...flagged.filter((i) => !material.includes(i)).map((i) => ({ ...i, severity: "minor" as const }))];
    } catch (e) { reviewed = false; material = [{ kind: "invented_fact", severity: "material", source_text: "", candidate_text: "", explanation: "fact review unavailable: " + (e as Error).message }]; }
    const describe = (m: ReviewIssue[]) => m.map((i) => `${i.kind}: source "${i.source_text}" vs rewrite "${i.candidate_text}" (${i.explanation})`);
    let repaired = false;
    for (let attempt = 0; attempt < 2 && (!det.ok || material.length); attempt++) {
      const problems = [...det.checks.filter((c) => !c.ok).map((c) => `${c.type} "${c.source}" became ${c.output ? `"${c.output}"` : "missing"}`),
        ...det.added.map((a) => `number "${a.text}" is not in the source`), ...describe(material)];
      const { edits } = await repairEdits(budget, source, final, problems).catch(() => ({ edits: [] }));
      const fixed = applyEdits(final, edits);
      if (!fixed.applied) break;
      final = keepSourceCase(mechanical(tidy(fixed.text)).text, source).text; repaired = true;
      det = compareFacts(framed.text, final, { names, preserve });
      // Re-judge only what was confirmed before the repair, so a fresh review's noise cannot fail a fixed text.
      material = await confirmMaterial(budget, source, final, material).catch(() => material);
    }
    return { det, issues: describe(material), material, minor, claims: 0, repaired, reviewed };
  }, (v) => ({ checks: v.det.checks.length, failed: v.det.checks.filter((c) => !c.ok).length + v.det.added.length, review_issues: v.issues.length, claims: v.claims }), (v) => (v.repaired ? ["one find/replace repair applied"] : []));

  const passed = verify.det.ok && verify.issues.length === 0;
  diagnostics()?.snapshot("verification.final", final);
  diagnostics()?.record("verification.result", { passed, material: verify.issues.length, luna_usd: budget.accountedUsd });
  const status = passed ? "pass" : req.fidelity === "strict" ? "fail" : "warn";
  if (cfg.humanize && status !== "fail") {
    assertRewriteReadability(source, final);
    if (!writing || verify.repaired) writing = await stage("verify", () => reviewWriting(budget, source, final), r => ({ writing_quality: r.quality, writing_defects: r.defects.length }));
    diagnostics()?.snapshot("verification.writing", writing);
    assertPublishable(writing.quality);
  }
  const changed_facts = [
    ...verify.det.checks.filter((c: FactCheck) => !c.ok).map(changedFromCheck),
    ...verify.det.added.map(changedFromAdded),
    ...verify.material.map((i) => ({ type: "claim" as const, source: i.source_text || i.explanation, output: i.candidate_text || null, ...(i.explanation ? { explanation: i.explanation } : {}) })),
  ];

  // detect source and output together (one worker call)
  const wantDetail = req.include.includes("signals_detail");
  const signals = await stage("detect", async () => {
    const texts = status === "fail" ? [source] : [source, final];
    const res = await score(texts.map(rendered), { sentences: wantDetail });
    const [src, out] = await Promise.all(res.map((r, i) => buildDetection(texts[i], r, { granularity: wantDetail ? "sentence" : "document", explain: wantDetail, platform: req.platform })));
    return { src, out: out ?? null };
  }, (): Record<string, number> => (status === "fail" ? {} : { same_place_pct: Math.round(skeleton(source, final).samePlace * 100), rhythm_x100: Math.round(rhythm(final) * 100) }));

  diagnostics()?.record("signals.result", { source_ai: signals.src.ai_likelihood, output_ai: signals.out?.ai_likelihood ?? null, fidelity_status: status });
  if (signals.out) assertRewriteImprovement(req.strength, signals.src.ai_likelihood, signals.out.ai_likelihood);

  /** How far the output moved from the draft's plan, which paraphrase detectors look for. Advisory; never fails a job. */
  function structureReport() {
    const place = skeleton(source, final).samePlace;
    const templated = templatedShare(final) >= 0.3;
    const strong = replanned?.status === "replanned" && place <= SKELETON_LIMITS.samePlace && !templated;
    return {
      status: (replanned?.status !== "replanned" ? "not_replanned" : strong ? "strong" : "weak") as "strong" | "weak" | "not_replanned",
      same_place: Number(place.toFixed(3)),
      ...(strong ? {} : { note: replanned?.status !== "replanned"
        ? "The draft's original plan was kept, so detectors with a paraphrase check (GPTZero) are likely to flag it."
        : templated ? "Schedule or spec-list formats (Label: value lines) read as templated whatever the wording; detectors often flag them."
        : "Much of the draft's sentence order survived, so paraphrase checks may still recognise it." }),
    };
  }
  const words_in = countWords(source), words_out = status === "fail" ? 0 : countWords(final);
  const includeSpans = req.include.includes("spans");
  const result: Rewrite = withSummary({
    id: newId("rw"), object: "rewrite", model: REWRITE_MODEL, duration_ms: Date.now() - t0,
    text: status === "fail" ? null : final,
    ...(req.platform === "thread" && status !== "fail" ? { posts: final.split(/\n\s*---\s*\n/).map((s) => s.trim()).filter(Boolean) } : {}),
    fidelity: {
      status,
      checks: verify.det.checks.map((c) => checkView(c, source, includeSpans)),
      changed_facts: passed ? [] : changed_facts,
      review: { status: verify.reviewed ? "completed" : "unavailable", material_changes: verify.reviewed ? verify.material.length : 0, minor_differences: verify.minor.length, repaired: verify.repaired },
      ...(verify.minor.length ? { notes: verify.minor.map((i) => `${i.kind}: "${i.source_text}" → "${i.candidate_text}"`) } : {}),
    },
    signals: {
      source: signalSummary(signals.src, wantDetail),
      output: signals.out ? signalSummary(signals.out, wantDetail) : null,
    },
    // Rewrites are billed on input words (the runner settles the same number).
    usage: { words_in, words_out, words_billed: status === "fail" ? 0 : words_in },
    ...(wantsDiff(req) && status !== "fail" ? { diff: wordDiff(source, final) } : {}),
    ...(voice && status !== "fail" ? { voice_match: voiceMatch(voice.traits, final) } : {}),
    ...(req.include.includes("trace") ? { trace } : {}),
    ...(status !== "fail" ? { structure: structureReport() } : {}),
  }, req);
  void candidatesTotal;
    const debug = { final_text: final, pieces: debugPieces, candidates: debugCands.map((c) => ({ piece: c.piece, round: c.round, text: c.text, rejections: c.rejections, facts_failed: [...c.facts.checks.filter((k) => !k.ok).map((k) => `${k.source} -> ${k.output}`), ...c.facts.added.map((a) => `+${a.text}`)], worst_p: c.doc ? Number(worstP(c.doc).toFixed(4)) : undefined, vote: c.vote, material: c.material, picked: (c as Candidate & { picked?: boolean }).picked })) };
  return { result, failed: status === "fail", luna_usd: budget.accountedUsd, debug };
}
