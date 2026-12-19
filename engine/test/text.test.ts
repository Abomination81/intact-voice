import { test } from "node:test";
import assert from "node:assert/strict";
import { sweep } from "../src/text/sweep.ts";
import { plainWords } from "../src/text/vocab.ts";
import { readingGrade } from "../src/text/readability.ts";
import { parseBlocks, layout, assemble } from "../src/text/blocks.ts";
import { compareFacts, canonicalNumber } from "../src/text/facts.ts";
import { candidateRejections, profanity } from "../src/text/filters.ts";
import { tidy, mechanical, removeIntroducedRepeats } from "../src/text/post.ts";
import { wordDiff } from "../src/text/diff.ts";

test("sweep removes bold, sentence dashes, semicolons and emoji bullets; keeps number ranges and headings", () => {
  const { text, report } = sweep("## Why it matters — really\n\n**Bold** claim — with a dash; and a semicolon.\n🚀 Launch fast\nPay 10–20% of value.\n---\n");
  assert.match(text, /^## Why it matters — really/);
  assert.match(text, /Bold claim, with a dash\. And a semicolon\./);
  assert.match(text, /^Launch fast$/m);
  assert.match(text, /10-20%/);
  assert.ok(report.bold === 1 && report.semicolons === 1 && report.emoji >= 1);
});

test("plain words keep case and inflection", () => {
  assert.equal(plainWords("Utilize it. We leveraged data, utilizing tools.").text, "Use it. We used data, using tools.");
  assert.equal(plainWords("In order to win").text, "To win");
});

test("reading grade separates plain from dense prose", () => {
  assert.ok(readingGrade("I buy old stuff. I sell it on eBay. It is easy.") < 4);
  assert.ok(readingGrade("Comprehensive organizational transformation necessitates multidimensional stakeholder alignment initiatives.") > 15);
});

test("blocks keep headings and code verbatim and group prose into pieces", () => {
  const doc = "# Title\n\nPara one is here.\n\nPara two is here.\n\n```js\nx()\n```\n\nPara three.";
  const l = layout(parseBlocks(doc), 150);
  assert.equal(l.pieces.length, 2);
  assert.equal(assemble(l, l.pieces.map((p) => p.text.toUpperCase())), "# Title\n\nPARA ONE IS HERE.\n\nPARA TWO IS HERE.\n\n```js\nx()\n```\n\nPARA THREE.");
});

test("facts: 14 days -> 14 weeks fails, 8k equals $8,000, links compared", () => {
  assert.equal(canonicalNumber("$8,000"), "8000");
  assert.equal(canonicalNumber("8k"), "8000");
  const bad = compareFacts("Escalate tickets older than 14 days. See brand.example/policy.", "Escalate tickets older than 14 weeks. See brand.example/policy.");
  assert.equal(bad.ok, false);
  assert.equal(bad.checks.find((c) => !c.ok)?.output, "14 weeks");
  const good = compareFacts("I made $8,000 this year. Details at brand.example/x.", "Made about 8k this year, details at brand.example/x");
  assert.equal(good.ok, true);
  const added = compareFacts("I made $8,000.", "I made $8,000 from 70 dressers.");
  assert.equal(added.ok, false);
});

test("filters reject new profanity, dashes, bullets, loops and truncation", () => {
  const src = "I flip furniture from Facebook Marketplace and made around $8,000 this year doing it with a pickup and chalk paint.";
  assert.deepEqual(profanity("flipping the shit out of it"), ["shit"]);
  assert.ok(candidateRejections(src, "I flip the shit out of furniture from Marketplace and made around $8,000 this year with a pickup and paint.", false).some((r) => r.startsWith("profanity")));
  assert.ok(candidateRejections(src, "I flip furniture — a lot of it — from Marketplace and made around $8,000 this year with a truck and paint.", false).includes("dash"));
  assert.ok(candidateRejections(src, src, true).includes("truncated"));
  assert.deepEqual(candidateRejections(src, "Furniture flipping on Facebook Marketplace got me around $8,000 this year. A pickup and some chalk paint did most of it.", false), []);
});

test("post-clean fixes spacing and lone i without rewriting words", () => {
  assert.equal(tidy("Hello  world .  Fine ( ok )"), "Hello world. Fine (ok)");
  assert.equal(mechanical("this year i have purchase 9 pallets. the the best one").text, "This year I have purchase 9 pallets. The best one");
  // a link after a sentence is not a sentence start: its scheme keeps its case (seen in a run: "Http://www.example.com")
  assert.equal(mechanical("See it. http://www.example.com/x and more. www.example.com").text, "See it. http://www.example.com/x and more. www.example.com");
  assert.equal(sweep("Read on. https://example.com/a. then this.").text, "Read on. https://example.com/a. Then this.");
});

test("diff merges delete+insert into replace", () => {
  const ops = wordDiff("14 days to a lead", "14 weeks to a lead");
  assert.deepEqual(ops.find((o) => o.op === "replace"), { op: "replace", from: "days", to: "weeks" });
});

test("assembled rewrites drop introduced repeated sentences and dangling repeated lines", () => {
  const line = "Small moments of rest give us the strength to keep moving forward, one calm step at a time";
  const source = `${line}, finding joy in the simple things that surround us each day.`;
  const output = `${line},\n\nFinding joy in the simple things that surround us each day.\n\n${line},\n\n${line},`;
  const result = removeIntroducedRepeats(output, source);
  assert.equal(result.removed, 2);
  assert.equal(result.text.split(line).length, 2);
  assert.match(result.text, /Finding joy/);
});

test("repeat cleanup preserves intentional source repetition, separate facts and fixed blocks", () => {
  const repeated = "We meet at the town library every Tuesday at nine.";
  const source = `${repeated}\n\n${repeated}`;
  assert.equal(removeIntroducedRepeats(source, source).removed, 0);
  const different = `${repeated}\n\nWe meet at the town library every Thursday at ten.`;
  assert.equal(removeIntroducedRepeats(different, source).text, different);
  const code = `\`\`\`text\n${repeated}\n${repeated}\n\`\`\``;
  assert.equal(removeIntroducedRepeats(code, source).text, code);
});

test("facts: unit synonyms, word numbers, ordinals, NxM sizes and month-only dates are the same facts", () => {
  const src = "Built three raised beds, 4 by 8 feet each, in April 2026. Harvested 68 pounds of tomatoes and 9 peppers total. Watered 20 minutes daily with a $35 drip line. Next year a fourth bed.";
  const out = "In April I built 3 beds, 4x8 ft. Got 68 lbs of tomatoes, only 9 total peppers. A $35 drip line ran 20 min a day. Next year: a 4th bed.";
  const r = compareFacts(src, out);
  assert.equal(r.ok, true, JSON.stringify(r.checks.filter((c) => !c.ok)) + JSON.stringify(r.added));
});

test("facts: a different real unit with the same value is a changed fact", () => {
  const r = compareFacts("Escalate after 14 days.", "Escalate after 14 weeks.");
  assert.equal(r.ok, false);
  const p = compareFacts("Prices rose 5%.", "Prices rose 5 points.");
  assert.equal(p.ok, true); // "points" is not a known unit: value kept, no unit conflict
});

import { allowedRemoval } from "../src/pipeline/reshape.ts";
import { rendered } from "../src/pipeline/detect.ts";
test("reshape review allows generic recap removal, never value drops", () => {
  const src = "I built a garden in April.\n\nThe soil cost $230 and the timer runs 20 minutes.\n\nRaised beds are worth it for anyone thinking about them.";
  const cand = "I built a garden in April.\n\nThe soil cost $230 and the timer runs 20 minutes.";
  const issue = (source_text: string, candidate_text = "") => ({ kind: "dropped_fact", severity: "material" as const, source_text, candidate_text, explanation: "omitted" });
  assert.equal(allowedRemoval(src, cand, issue("Raised beds are worth it for anyone thinking about them.")), true);
  assert.equal(allowedRemoval(src, cand, issue("The soil cost $230")), false);
  assert.equal(allowedRemoval(src, cand, { ...issue("I built a garden"), kind: "changed_claim", explanation: "reversed" }), false);
});
test("rendered keeps offsets and hides markdown markers", () => {
  const t = "## The Setup\n\nI used **bold** here.";
  const r = rendered(t);
  assert.equal(r.length, t.length);
  assert.ok(!r.includes("#") && !r.includes("**"));
  assert.equal(r.slice(r.indexOf("The Setup"), r.indexOf("The Setup") + 9), "The Setup");
});

import { calmCaps } from "../src/text/post.ts";
test("calmCaps lowers shouting but keeps source acronyms and sentence starts", () => {
  const r = calmCaps("I LOVE my SEO tool. HUGE win AND more.", "My SEO tool works.");
  assert.equal(r.text, "I love my SEO tool. Huge win and more.");
  assert.equal(mechanical("Hopes and fears..\nOk").text.startsWith("Hopes and fears.\n"), true);
});

import { stripFraming, headingPolicy } from "../src/text/framing.ts";
test("framing: fact-free roadmap, recap, engagement and label lines go; sentences with facts stay", () => {
  const t = "I built 3 beds in April. Now I'm ready to share what worked, what didn't, and what I learned.\n\nThe reality check:\nOne hire left after 2 months.\n\nMiddle paragraph with a question? Have you tried this?\n\nAnother middle paragraph.\n\nOne more paragraph before the end.\n\nFor anyone considering raised beds, it was worth it. Have you found a trick that works? I'd love to hear it in the comments. If you're on the fence, the $35 timer helped most.";
  const r = stripFraming(t);
  assert.deepEqual(r.removed.map((x) => x.kind).sort(), ["engagement", "engagement", "label", "recap", "roadmap"]);
  assert.match(r.text, /I built 3 beds in April\./);
  assert.match(r.text, /\$35 timer/);
  assert.match(r.text, /Have you tried this\?/); // middle paragraphs are left alone
});
test("headings: short posts keep the title only; plain platforms lose markers", () => {
  const short = "# Title\n\nShort body here.\n\n## Section\n\nMore body.";
  assert.equal(headingPolicy(short, "blog").text, "# Title\n\nShort body here.\n\nMore body.");
  assert.equal(headingPolicy(short, "linkedin").text, "Title\n\nShort body here.\n\nMore body.");
  const long = "# T\n\n" + "word ".repeat(450) + "\n\n## S\n\nx";
  assert.equal(headingPolicy(long, "blog").dropped, 0);
});

test("facts: a repeated value only has to survive once; 4X8 parses", () => {
  const r = compareFacts("I built three beds, each 4 by 8 feet. All three beds did well. It was my first garden, my first time.", "I made 3 beds, 4X8. They all did well. My first garden.");
  assert.equal(r.ok, true, JSON.stringify(r.checks.filter((c) => !c.ok)));
  assert.equal(compareFacts("It ran 14 days.", "It ran 14 weeks.").ok, false);
});

import { smallEdit, keepParagraphs } from "../src/text/post.ts";
test("proofread edits must be small; paragraphs are kept", () => {
  assert.equal(smallEdit("Halfed our", "Halved our"), true);
  assert.equal(smallEdit("probably lead to", "probably led to"), true);
  assert.equal(smallEdit("Peppers were a bummer", "The peppers were disappointing"), false);
  assert.equal(smallEdit("got 9 peppers", "got 8 peppers"), false);
  assert.equal(keepParagraphs("One.\nTwo.", "A.\n\nB."), "One.\n\nTwo.");
  assert.equal(keepParagraphs("One.\nTwo.", "A. B."), "One.\nTwo.");
});

test("layout balances pieces and never leaves a short tail", () => {
  const para = (n: number) => Array.from({ length: n }, (_, i) => "w" + i).join(" ");
  const l = layout(parseBlocks([para(70), para(60), para(70)].join("\n\n")));
  assert.deepEqual(l.pieces.map((p) => p.words), [130, 70]);
  assert.ok(Math.min(...l.pieces.map((p) => p.words)) >= 70);
  assert.equal(layout(parseBlocks([para(80), para(80)].join("\n\n"))).pieces.length, 1);
  const withHead = layout(parseBlocks(para(50) + "\n\n## H\n\n" + para(120) + "\n\n" + para(120)));
  assert.deepEqual(withHead.pieces.map((p) => p.words), [50, 120, 120]);
  assert.equal(assemble(withHead, withHead.pieces.map((p) => p.text)).includes("## H"), true);
});

import { layoutVariants, sameWords } from "../src/text/layouts.ts";
test("layout variants move paragraph breaks only and keep headings in place", () => {
  const t = "# Title\n\nOne is here. Two is here. Three is here. Four is here.\n\nFive is here. Six is here. Seven is here.\n\n## Next part\n\nEight is here. Nine is here. Ten is here. Eleven is here. Twelve is here.";
  const vs = layoutVariants(t);
  assert.ok(vs.length >= 4);
  for (const v of vs) {
    assert.ok(sameWords(v.text, t), v.name);
    assert.match(v.text, /^# Title\n\n/);
    assert.match(v.text, /\n\n## Next part\n\n/);
    assert.ok(v.text.indexOf("Seven") < v.text.indexOf("## Next part") && v.text.indexOf("Eight") > v.text.indexOf("## Next part"), v.name);
  }
});

test("filters reject slash-separated spec lists the source did not have", () => {
  const src = "The identity system covers strategy, a logo suite, typography and color, and it costs between $6,500 and $9,000 in total for most clients.";
  assert.ok(candidateRejections(src, "A full identity system (strategy / logo suite / typography / color) runs $6,500 to $9,000 for most of the clients I work with.", false).includes("slash list"));
  assert.ok(!candidateRejections(src, "A full identity system covers strategy, logos, type and color. It runs $6,500 to $9,000 for most of my clients and/or their teams.", false).includes("slash list"));
});

test("framing: inline labelled morals lose the label, keep the sentence", () => {
  const r = stripFraming("I charged $250 and worked 18 hours. Lesson: what wins the job can still sink it.\n\nMiddle.\n\nMore middle.\n\nEnd here.");
  assert.match(r.text, /hours\. What wins the job can still sink it\./);
  assert.ok(r.removed.some((x) => x.kind === "label" && /Lesson/.test(x.text)));
  assert.equal(stripFraming("The lesson plan cost $40.").text, "The lesson plan cost $40.");
});

import { keepSourceCase } from "../src/text/post.ts";
test("keepSourceCase: a noun the draft wrote in lower case stays lower case unless it opens a sentence", () => {
  const src = "That's why we're excited to introduce Smart Reminders. Invoices unpaid after 14 days are now escalated automatically. In our beta, teams recovered $32,960 in late payments. Learn more at example.com/reminders.";
  const r = keepSourceCase("Introducing Smart Reminders. That's easier invoicing for Teams that invoice. $32,960 in late payment recovery for beta Teams. Teams love it.\n\nSee it at example.com/reminders.", src);
  assert.equal(r.text, "Introducing Smart Reminders. That's easier invoicing for teams that invoice. $32,960 in late payment recovery for beta teams. Teams love it.\n\nSee it at example.com/reminders.");
  assert.deepEqual(r.fixed, ["Teams -> teams"]);
  // names the draft capitalised mid-sentence are never touched; heading lines are left alone
  assert.equal(keepSourceCase("We built Reminders for you.\n\n# Teams First\n\nBody.", src).text, "We built Reminders for you.\n\n# Teams First\n\nBody.");
  // singular and plural guard each other; quotes, list markers and colons count as sentence starts
  assert.equal(keepSourceCase("Each Team pays. Then: Teams win. \"Teams win.\" We say \"Teams\" a lot.\n- Teams first", "Our teams pay.").text, "Each team pays. Then: Teams win. \"Teams win.\" We say \"teams\" a lot.\n- Teams first");
  // all-caps and acronyms are calmCaps' job, not this guard's
  assert.equal(keepSourceCase("TEAMS win with AI.", "teams and ai").text, "TEAMS win with AI.");
  // a brand that the draft only wrote inside a link is not a common noun, and link paths keep their case
  assert.equal(keepSourceCase("Thanks for using Intactvoice. See example.com/Teams and Teams.", "Learn more at example.com/reminders. Our teams.").text, "Thanks for using Intactvoice. See example.com/Teams and teams.");
});

import { tautologies } from "../src/text/filters.ts";
test("tautology: a relative clause repeating its head's lemma is flagged; a candidate that adds one is rejected", () => {
  assert.deepEqual(tautologies("Now invoices unpaid after 14 days are escalated. That's easier invoicing for Teams that invoice."), ["That's easier invoicing for Teams that invoice."]);
  assert.deepEqual(tautologies("A guide for writers who write every day."), ["A guide for writers who write every day."]);
  assert.deepEqual(tautologies("Smart reminders for teams that chase late payments. Discounts for clients who pay early. A system that sends reminders. We paid for that invoice."), []);
  const src = "Invoices unpaid after 14 days are escalated automatically. In the beta, teams recovered $32,960 in late payments.";
  assert.ok(candidateRejections(src, "Invoices unpaid after 14 days get escalated automatically. That's easier invoicing for teams that invoice. Beta teams recovered $32,960 in late payments.", false).includes("tautology"));
  assert.ok(!candidateRejections(src, "Invoices unpaid after 14 days get escalated automatically. Beta teams recovered $32,960 in late payments.", false).includes("tautology"));
});
