/**
 * AI writing guide: instructions customers give their own AI so drafts need less rewriting. One source for the
 * public page (/guides/writing-guide) and the plain-text version an AI reads (/ai-writing-guide.md). Each rule comes from what
 * we measured while building Rewrite (detector tests, GPTZero checks, fidelity reviews), summarised in `why`.
 */
import { brand } from "./brand";

export type GuideRule = { rule: string; example?: string; why: string };
export type GuideGroup = { id: string; title: string; intro: string; rules: GuideRule[] };

export const guideUrlPath = "/ai-writing-guide.md";

export const guideGroups: GuideGroup[] = [
  {
    id: "structure", title: "Structure", intro: "Detectors read the shape of a piece before its words. These moves are the strongest giveaways, and rewording never removes them.",
    rules: [
      { rule: "Open with the most concrete thing: a number, a moment, the news or the ask. Do not announce what the piece will cover.", example: "Not \"Here's what I learned from my first year as a landlord.\" Instead: \"The water heater died four months after closing. $1,180.\"", why: "Roadmap openers were among the most AI-scored sentences in every draft we tested." },
      { rule: "Do not end with a recap, a \"bottom line\", key takeaways, a moral or a question asking readers to comment. Stop on a plain fact or what happens next.", example: "Cut lines like \"Six months in and I'm glad I did it\" and \"Have you tried this? I'd love to hear in the comments.\"", why: "Closing morals and comment bait scored as AI on their own, and in short posts they decide the whole score." },
      { rule: "Tell things in the order a person would remember them, not in tidy parallel sections. Spend longer on one or two points and pass quickly over others.", why: "Paraphrase detectors recognise a draft by where its sentences sit. Rewrites that kept the original order were flagged; rebuilt ones passed." },
      { rule: "Make paragraphs uneven: a one-sentence paragraph here, a long one there. Do not make every paragraph a topic sentence plus two supporting sentences.", why: "Even, essay-shaped paragraphs scored as AI even when every sentence was rewritten." },
      { rule: "In posts under about 400 words, use no sub-headings. Never use label lines such as \"The results:\", \"Lesson:\" or \"The reality check:\".", why: "Sub-headings alone moved short posts from human to AI on our detectors." },
      { rule: "Write lists as sentences. No bullet points, numbered lists or bold text in normal prose.", why: "List formatting is one of the plainest machine signals, and people rarely format a post that way." },
    ],
  },
  {
    id: "sentences", title: "Sentences and words", intro: "Smaller signals, but they add up across a piece.",
    rules: [
      { rule: "Vary sentence length a lot. Some very short. Others run on for a while because the thought needs the room.", why: "Uneven sentence length was common to the rewrites that passed GPTZero." },
      { rule: "No em dashes, no semicolons, and no \"It's not X, it's Y\" constructions.", why: "These are among the most over-used patterns in model writing." },
      { rule: "Do not list things in threes by reflex, and do not end sentences with an \"-ing\" clause that explains the point (\", highlighting…\", \", making it…\").", why: "Both appear several times more often in model text than in human text." },
      { rule: "Avoid hype words: crucial, leverage, seamless, game-changer, delve, navigate, landscape, robust, elevate, unlock, pivotal, journey.", why: "Detectors and readers both treat these as tells." },
      { rule: "Do not write maxims or slogans (\"You don't need to be the cheapest, you need to be the clearest\"). Say the specific thing that happened instead.", why: "Punchy general lessons kept rewrites flagged even after everything else changed." },
      { rule: "Use plain words a 9th grader knows.", why: "Plain wording reads as human and loses nothing in the rewrite." },
    ],
  },
  {
    id: "facts", title: "Facts and specifics", intro: "Specifics are what make writing sound like a person, and they are what Rewrite protects.",
    rules: [
      { rule: "Include real specifics: numbers, prices, dates, names, places, and details only this writer would know. Do not invent any.", why: "Rewrite checks numbers, dates and links in code and names and claims with a model review, so the specifics you give survive, or the change is flagged." },
      { rule: "If a fact is missing, leave a visible placeholder like [NEED: price] instead of making one up.", why: "Made-up facts are the one thing Rewrite cannot fix, because it keeps your facts as they are." },
      { rule: "State each fact once. Do not repeat the headline number in the closing.", why: "Repeated facts usually come from a recap, which reads as AI." },
    ],
  },
  {
    id: "format", title: "Format and length", intro: "Some formats read as generated whatever the wording. Avoid them when you can.",
    rules: [
      { rule: "Aim for at least 150 words. Very short texts give the rewrite too little to work with.", why: "Short texts were the hardest to move on every detector." },
      { rule: "Write schedules and specs as sentences where you can, not rows of \"Label: value\" lines.", why: "Timetable and spec-list formats were flagged even after a full rewrite." },
      { rule: "No emoji, hashtags or numbered thread markers (1/, 2/) unless the platform truly needs them.", why: "Templated social formats are among the most flagged genres." },
      { rule: "Send the draft to Rewrite as it is. Do not run it through another paraphraser or humanizer first.", why: "Other tools often change facts. We found one changed four facts in a 250-word post." },
    ],
  },
];

/** The instructions an AI gets from the link: plain markdown, imperative, no page chrome. */
export function guideMarkdown(): string {
  const lines = [
    `# Writing guide for AI assistants (${brand.name})`,
    "",
    `You are drafting text that will be edited by ${brand.name} Rewrite, which makes AI drafts read more like a person wrote them and checks numbers, dates, links, names and claims against your draft. Follow these instructions so the draft needs less rewriting. They change how you structure and word the piece; they never ask you to change, drop or invent facts.`,
    "",
  ];
  for (const g of guideGroups) {
    lines.push(`## ${g.title}`, "");
    for (const r of g.rules) lines.push(`- ${r.rule}${r.example ? ` ${r.example}` : ""}`);
    lines.push("");
  }
  lines.push(
    "## Before you finish",
    "",
    "- Check the first and last paragraphs: no announcement at the start, no recap, moral or comment request at the end.",
    "- Check for headings, label lines, bullet points, bold, em dashes and semicolons, and remove them.",
    "- Check that every number, name, date and price is real and comes from the user. Use [NEED: ...] for anything missing.",
    "",
    `Source: https://${brand.domain}/guides/writing-guide`,
  );
  return lines.join("\n") + "\n";
}

/** A short version to paste into an AI's custom instructions. */
export function guidePrompt(): string {
  return [
    `When you write blog posts, social posts, emails or web copy for me, follow the ${brand.name} writing guide at https://${brand.domain}${guideUrlPath}. In short:`,
    "- Open with the most concrete thing. No intro that announces what the piece covers, and no recap, moral or comment question at the end.",
    "- Tell things in the order a person would remember them, with uneven paragraphs and sentence lengths.",
    "- No sub-headings in short posts, no label lines (\"Lesson:\"), no bullets, bold, em dashes or semicolons.",
    "- No \"it's not X, it's Y\", no reflexive lists of three, no hype words, no maxims.",
    "- Use my real numbers, names and dates. Never invent facts; write [NEED: ...] where something is missing.",
    "- At least 150 words. Avoid rows of \"Label: value\" lines, emoji and hashtags.",
  ].join("\n");
}
