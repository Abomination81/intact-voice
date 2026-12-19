import Link from "next/link";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { LegalToc } from "./LegalToc";
import { policies } from "./policies";

export type Clause = { id: string; title: string; body: React.ReactNode };

/** Typography for clause bodies. Shared by every legal page so they read the same. */
export const proseCls =
  "space-y-4 text-[15.5px] leading-[1.75] text-ink-2 [&_a]:font-medium [&_a]:text-accent [&_a]:underline-offset-2 [&_a:hover]:underline [&>ol>li]:pl-1 [&>ul>li]:pl-1 [&>ol]:list-[lower-alpha] [&>ol]:space-y-2.5 [&>ol]:pl-6 [&>ul]:list-disc [&>ul]:space-y-2 [&>ul]:pl-6 [&_strong]:font-semibold [&_strong]:text-ink [&>h3]:pt-2 [&>h3]:font-display [&>h3]:text-[17px] [&>h3]:font-semibold [&>h3]:tracking-[-0.01em] [&>h3]:text-ink [&_code]:rounded [&_code]:bg-bg-subtle [&_code]:px-1 [&_code]:py-px [&_code]:font-mono [&_code]:text-[13px] [&_code]:text-ink";

/** Policy list for the left column (desktop) and the chip row (mobile). */
function PolicyNav({ current }: { current: string }) {
  return (
    <div className="mt-8 border-t border-line pt-6">
      <p className="text-[12px] font-medium uppercase tracking-wider text-muted">Policies</p>
      <ul className="mt-3 space-y-0.5">
        {policies.map((p) => {
          const on = p.href === current;
          return (
            <li key={p.href}>
              <Link href={p.href} aria-current={on ? "page" : undefined}
                className={cn("flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] transition-colors", on ? "bg-accent-soft font-medium text-accent-ink" : "text-muted hover:bg-bg-subtle hover:text-ink")}>
                <p.icon className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden />{p.short}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function PolicyChips({ current }: { current: string }) {
  return (
    <nav aria-label="Policies" className="-mx-5 mt-8 overflow-x-auto px-5 [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:hidden [&::-webkit-scrollbar]:hidden">
      <ul className="flex w-max gap-2">
        {policies.map((p) => {
          const on = p.href === current;
          return (
            <li key={p.href}>
              <Link href={p.href} aria-current={on ? "page" : undefined}
                className={cn("inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12.5px] font-medium transition-colors",
                  on ? "bg-ink text-white" : "bg-white text-ink-2 hairline hover:bg-bg-subtle")}>
                <p.icon className="size-3.5" strokeWidth={1.75} aria-hidden />{p.short}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * Shared frame for every page under /legal: breadcrumb, title, last-updated date,
 * optional plain-terms summary, a sticky contents list with the policy switcher (desktop), and numbered clauses.
 */
export function LegalDoc({ href, title, updated, lede, summary, clauses, numbered = true, intro, hero, wide }: {
  href: string; title: string; updated: string; lede?: React.ReactNode; summary?: React.ReactNode;
  clauses: Clause[]; numbered?: boolean; intro?: React.ReactNode; hero?: React.ReactNode; wide?: boolean;
}) {
  const toc = clauses.map((c, i) => ({ id: c.id, label: numbered ? `${i + 1}. ${c.title}` : c.title }));
  return (
    <div className="relative">
      <div className="container-x pt-12 sm:pt-16">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13px] text-muted">
          <Link href="/legal" className="hover:text-ink">Legal</Link>
          <ChevronRight className="size-3.5" strokeWidth={1.75} aria-hidden />
          <span className="text-ink-2" aria-current="page">{title}</span>
        </nav>
        <h1 className="h-display mt-4 max-w-[900px] text-balance">{title}</h1>
        {lede && <p className="lede mt-5 max-w-[760px]">{lede}</p>}
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13.5px] text-muted">
          <span>Last updated <time className="font-medium text-ink-2">{updated}</time></span>
        </div>

        <PolicyChips current={href} />

        {summary && (
          <div className="mt-8 max-w-[860px] rounded-3xl bg-bg-subtle p-5 text-[15px] leading-relaxed text-ink-2 hairline sm:p-7">
            <p className="font-display text-[15px] font-semibold text-ink">In plain terms</p>
            <div className="mt-3 [&_li]:pl-1 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5 [&_a]:font-medium [&_a]:text-accent [&_a:hover]:underline">{summary}</div>
          </div>
        )}

        {hero}

        <details className="group mt-8 rounded-2xl bg-white hairline lg:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-[14px] font-medium text-ink [&::-webkit-details-marker]:hidden">
            On this page
            <ChevronDown className="size-4 text-muted transition-transform group-open:rotate-180" strokeWidth={1.75} aria-hidden />
          </summary>
          <ul className="space-y-1 border-t border-line px-4 py-3">
            {toc.map((t) => <li key={t.id}><a href={`#${t.id}`} className="block py-1 text-[13.5px] text-muted hover:text-ink">{t.label}</a></li>)}
          </ul>
        </details>

        <div className="mt-10 grid gap-12 lg:mt-14 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-16">
          <LegalToc items={toc} footer={<PolicyNav current={href} />} />
          <article className={cn("min-w-0", wide ? "max-w-[880px]" : "max-w-[760px]")}>
            {intro}
            {clauses.map((c, i) => (
              <section key={c.id} id={c.id} className="scroll-mt-24 border-t border-line pb-4 pt-8 first:border-t-0 first:pt-0">
                <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-ink">
                  {numbered && <span className="mr-2 tabular-nums text-muted">{i + 1}.</span>}{c.title}
                </h2>
                <div className={cn("mt-4", proseCls)}>{c.body}</div>
              </section>
            ))}
          </article>
        </div>
      </div>
    </div>
  );
}

/** Compact table for legal pages. Scrolls horizontally inside its own box on small screens. */
export function LegalTable({ head, rows, className }: { head: React.ReactNode[]; rows: React.ReactNode[][]; className?: string }) {
  return (
    <div className={cn("-mx-1 overflow-x-auto rounded-2xl bg-white px-1 hairline", className)}>
      <table className="w-full min-w-[560px] border-collapse text-left text-[13.5px] leading-snug">
        <thead>
          <tr className="border-b border-line">
            {head.map((h, i) => <th key={i} scope="col" className="px-4 py-3 text-[12px] font-medium uppercase tracking-[0.05em] text-muted">{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">
          {rows.map((r, i) => (
            <tr key={i} className="align-top">
              {r.map((c, j) => <td key={j} className={cn("px-4 py-3", j === 0 ? "font-medium text-ink" : "text-ink-2")}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Highlighted note inside a clause. */
export function LegalNote({ children, tone = "accent" }: { children: React.ReactNode; tone?: "accent" | "warn" }) {
  return (
    <div className={cn("rounded-2xl px-5 py-4 text-[14.5px] leading-relaxed",
      tone === "accent" ? "bg-accent-soft/70 text-ink-2 ring-1 ring-inset ring-accent/15" : "bg-[#FEF4E2] text-[#6b4300] ring-1 ring-inset ring-mixed/30")}>
      {children}
    </div>
  );
}
