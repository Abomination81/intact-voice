/**
 * Guide body model. Each guide is typed data: sections of blocks with a light inline syntax
 * ([text](url), **bold**, *em*, `code`) rendered by components/guides/Inline.
 * The files next to this one are generated from the Markdown drafts in /IntactVoice/drafts
 * by drafts/build-guides.mjs, so edit the draft and regenerate to keep both in step.
 */
export type Block =
  | { kind: "p"; text: string }
  | { kind: "h3"; text: string }
  | { kind: "list"; ordered: boolean; items: string[] }
  | { kind: "checklist"; items: string[] }
  | { kind: "callout"; tone: "note" | "caution" | "key"; title?: string; text: string[] }
  | { kind: "table"; head: string[]; rows: string[][]; caption?: string }
  | { kind: "figure"; id: string };

export type GuideSection = { id: string; title: string; blocks: Block[] };

export type GuideSource = { title: string; url: string; publisher: string; date: string; note?: string };

export type GuideFaq = { q: string; a: string[] };

export type GuideBody = {
  slug: string;
  /** Standfirst under the title. */
  dek: string;
  /** Text before the first heading. */
  intro: Block[];
  sections: GuideSection[];
  sources: GuideSource[];
  faq: GuideFaq[];
  related: string[];
  wordCount: number;
};
