import Link from "next/link";
import type { GuideMeta } from "@/lib/guides";
import { cn } from "@/lib/cn";
import { GuideArt } from "./GuideArt";

export const fmtDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** Cover art key for each category. */
export const artFor = (g: GuideMeta) =>
  g.slug === "why-ai-content-sounds-the-same" ? "Sameness" : ({ Writing: "Writing", Editing: "Editing", Detection: "Detection", Search: "Search", Comparison: "Comparison" } as Record<string, string>)[g.category] ?? "Writing";

export function CategoryPill({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center rounded-full bg-white px-2.5 py-1 text-[11.5px] font-medium text-ink-2 ring-1 ring-line", className)}>{children}</span>;
}

export function GuideMetaLine({ g, className }: { g: GuideMeta; className?: string }) {
  return (
    <p className={cn("flex flex-wrap items-center gap-x-2 text-[13px] text-caption", className)}>
      <span>{g.readingMinutes} min read</span><span aria-hidden>·</span>
      <span>Updated <time dateTime={g.updated}>{fmtDate(g.updated)}</time></span>
    </p>
  );
}

export function GuideCard({ g, compact = false }: { g: GuideMeta; compact?: boolean }) {
  return (
    <LinkCard href={`/guides/${g.slug}`} art={artFor(g)} category={g.category} title={g.title}
      description={compact ? undefined : g.description} meta={<GuideMetaLine g={g} />} compact={compact} />
  );
}

/** The card shell shared by guide articles and the two standing guides (Research, Writing guide). */
export function LinkCard({ href, art, category, title, description, meta, compact = false }: {
  href: string; art: string; category: string; title: string; description?: string; meta?: React.ReactNode; compact?: boolean;
}) {
  return (
    <Link href={href}
      className="group flex h-full flex-col overflow-hidden rounded-[24px] border border-line bg-white transition-colors duration-300 hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
      <div className="relative">
        <GuideArt category={art} className={compact ? "aspect-[16/8]" : "aspect-[16/9]"} />
        <CategoryPill className="absolute top-4 left-4">{category}</CategoryPill>
      </div>
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <h3 className="font-display text-[19px] leading-[1.25] font-semibold tracking-[-0.015em] text-ink text-balance">{title}</h3>
        {description && <p className="mt-2.5 line-clamp-3 text-[15px] leading-relaxed text-muted">{description}</p>}
        <div className="mt-auto flex items-end justify-between gap-3 pt-5">
          {meta ?? <span />}
          <span className="link-more text-[14px]" aria-hidden>Read ›</span>
        </div>
      </div>
    </Link>
  );
}
