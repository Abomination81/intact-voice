/**
 * Document moves that MELD reads as AI no matter how the words are rephrased, and that the 12B keeps when it rewrites:
 *   roadmaps    "Now that the season is over, I'm ready to share what worked, what didn't..."
 *   recaps      "For anyone considering raised beds, this first season proved it's worth the effort."
 *   engagement  "Have you experimented with your hiring process? I'd love to hear what worked."
 *   labels      short "The reality check:" lines left over from bold headings
 * MELD scores a document by its hottest quarter of tokens, so in a short post these few sentences decide the score.
 * Only sentences that carry no checkable fact (number, date, link) are removed; anything with a fact stays.
 */
import { extractFacts } from "./facts.ts";
import { countWords } from "contract";

const ROADMAP = [
  /\b(?:I'm|I am|we're|we are) (?:ready|going|excited|happy) to (?:share|break down|walk you through|tell you|cover)\b/i,
  /\b(?:let me|I'll|I will|we'll|we will) (?:share|break down|walk you through|cover|explain|go over|tell you)\b.*\b(?:what|how|why|lessons?|learned|journey|happened)\b/i,
  /^here(?:'s| is) (?:exactly |what |how |why |everything )/i,
  /\bin this (?:post|article|guide|piece)\b/i,
  /\b(?:what worked|what didn't|what I(?:'ve)? learned)\b.*\b(?:what worked|what didn't|what I(?:'ve)? learned|lessons)\b/i,
];
const RECAP = [
  /^(?:in conclusion|in summary|to sum up|overall|all in all|ultimately|the bottom line)\b/i,
  /^(?:for anyone|if you(?:'re| are)) (?:considering|thinking about|on the fence|looking to|wondering)\b/i,
  /\b(?:proved|proves|shows?|showed) (?:that )?(?:it(?:'s| is)|it was) (?:worth|well worth)\b/i,
  /\bpays? (?:dividends|for itself|off)\b.*\b(?:quickly|fast|in no time)\b/i,
  /\b(?:start with one of these|build from there|take(?:s)? it one step at a time)\b/i,
];
const ENGAGEMENT = [
  /\bI'd love to hear\b/i, /\blet me know (?:in the comments|below|what you think)\b/i, /\b(?:drop|share) (?:a comment|your thoughts|yours) below\b/i,
  /^(?:have|has|what's|what is|how about|do|did) you\b.*\?$/i, /^what (?:worked|has worked|about you)\b.*\?$/i,
];

export type FramingHit = { kind: "roadmap" | "recap" | "engagement" | "label"; text: string };

// "first season" is not a checkable fact here; digits, number words with units, dates and links are.
const hasFacts = (s: string) => extractFacts(s).some((f) => f.type !== "name" && !(f.unit === "ordinal" && !/\d/.test(f.text)));
const SENT = /[^.!?\n]+(?:[.!?]+["')\]]*|$)/g;

/** "Lesson: price the outcome." -> "Price the outcome." The labelled moral is the tell; the sentence itself stays. */
const INLINE_LABEL = /(^|[.!?]["')\]]?\s+|\n)((?:the |my |key |big |biggest |main )?(?:lesson|takeaway|bottom line|moral of the story|pro tip|key point|the point|tl;?dr)s?:\s+)(\S)/gi;

/** Remove fact-free roadmap, recap and engagement sentences from the opening and closing paragraphs, and label lines. */
export function stripFraming(input: string): { text: string; removed: FramingHit[] } {
  const removed: FramingHit[] = [];
  const text = input.replace(INLINE_LABEL, (_m, pre: string, label: string, first: string) => { removed.push({ kind: "label", text: label.trim() }); return pre + first.toUpperCase(); });
  const blocks = text.split(/\n\s*\n/);
  const proseIdx = blocks.map((b, i) => (/^\s*(?:#|```|\|)/.test(b) ? -1 : i)).filter((i) => i >= 0);
  const first = proseIdx.slice(0, 2), last = proseIdx.slice(-2);
  const out = blocks.map((block, i) => {
    const lines = block.split("\n").filter((line) => {
      const t = line.trim();
      if (/^[A-Z][^.!?]{0,40}:$/.test(t) && countWords(t) <= 5 && !hasFacts(t)) { removed.push({ kind: "label", text: t }); return false; }
      return true;
    });
    if (!first.includes(i) && !last.includes(i)) return lines.join("\n");
    return lines.map((line) => {
      const sents = line.match(SENT) ?? [line];
      const keep = sents.filter((s) => {
        const t = s.trim();
        if (!t || hasFacts(t)) return true;
        const kind = first.includes(i) && ROADMAP.some((r) => r.test(t)) ? "roadmap"
          : last.includes(i) && RECAP.some((r) => r.test(t)) ? "recap"
          : last.includes(i) && ENGAGEMENT.some((r) => r.test(t)) ? "engagement" : null;
        if (kind) removed.push({ kind, text: t });
        return !kind;
      });
      return keep.join("").trim();
    }).filter((l) => l.trim()).join("\n");
  }).filter((b) => b.trim());
  return { text: out.join("\n\n").trim(), removed };
}

/**
 * Headings policy. Detectors read "## Lessons Learned" style sub-headings as AI (on short posts they alone move MELD
 * from ~0.2 to ~0.7), and people rarely put four sub-headings in a 300-word post. Posts under 400 words of body keep their title and lose
 * sub-headings; plain-prose platforms lose all headings (the title becomes a plain first line). Long blog posts keep them.
 */
export function headingPolicy(text: string, platform: string, shortBelow = 400): { text: string; dropped: number } {
  const words = countWords(text.replace(/^\s{0,3}#{1,6}\s.*$/gm, ""));
  const plain = ["x", "linkedin", "email", "thread"].includes(platform);
  if (!plain && words >= shortBelow) return { text, dropped: 0 };
  let dropped = 0, sawTitle = false;
  const lines = text.split("\n").flatMap((line) => {
    const m = /^\s{0,3}(#{1,6})\s+(.*)$/.exec(line);
    if (!m) return [line];
    const isTitle = !sawTitle && m[1].length === 1;
    sawTitle = true;
    if (isTitle) return plain ? [m[2].trim()] : [line];
    dropped++;
    return [];
  });
  return { text: lines.join("\n").replace(/\n{3,}/g, "\n\n").trim(), dropped };
}
