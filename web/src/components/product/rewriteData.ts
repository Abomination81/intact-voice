import { demoLink, draftSentences } from "@/components/home/content";
import { personaById, type PersonaId } from "@/components/home/personas";

export type Platform = "blog" | "x" | "linkedin" | "email";
export type Strength = "light" | "standard" | "deep";

export const platforms: { id: Platform; label: string; hint: string }[] = [
  { id: "blog", label: "Blog", hint: "Keeps your headings and paragraphs" },
  { id: "x", label: "X", hint: "Headings dropped, written as an X post" },
  { id: "linkedin", label: "LinkedIn", hint: "Headings dropped, written as a LinkedIn post" },
  { id: "email", label: "Email", hint: "Headings dropped, written as an email" },
];

export const sourceText = draftSentences.map((s) => s.draft).join(" ");
/** Rewrites bill the words you send in, not the words that come back. */
const sourceWords = sourceText.split(/\s+/).length;

const LIGHT = [
  "Getting paid on time matters.",
  "Smart Reminders now escalates any invoice unpaid after 14 days, automatically.",
  "In the beta, teams recovered $32,960 in late payments.",
];

/** Illustrative AI-detector scores (0 to 1) by strength; standard and deep come from the persona. */
const LIGHT_SCORE = 0.41;
const MATCH: Record<Strength, number> = { light: 0.62, standard: 0.91, deep: 0.94 };

export type Output = { subject?: string; title?: string; blocks: string[]; chars: number; words: number; score: number; match: number };

export function compose(voice: PersonaId, platform: Platform, strength: Strength): Output {
  const p = personaById(voice);
  const core = strength === "light" ? LIGHT : strength === "deep" ? p.deep : p.standard;
  const linkLine = `${p.linkLead || (p.lines ? "" : "Details: ")}${demoLink}`;
  const sep = p.lines && strength !== "light" ? "\n" : " ";
  const blocks = platform === "linkedin" ? [...core, linkLine] : [core.join(sep), linkLine];
  const score = strength === "light" ? LIGHT_SCORE : strength === "deep" ? Math.max(0.02, p.after - 0.01) : p.after + 0.06;
  return { blocks, chars: blocks.join("\n\n").length, words: sourceWords, score, match: MATCH[strength] };
}

export const factPattern = new RegExp(`(14 days|\\$32,960|${demoLink.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")})`, "g");
export const factStrings = ["14 days", "$32,960", demoLink];
export const splitFacts = (t: string) =>
  t.split(factPattern).filter(Boolean).map((p) => ({ t: p, fact: factStrings.includes(p) }));
