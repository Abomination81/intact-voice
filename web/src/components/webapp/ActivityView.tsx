"use client";
/** Metadata-only log of web app runs (GET /app/v1/activity): when, which kind and preset, words used and how it ended. */
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { ArrowRight, AudioLines, ListChecks, Lock, ScanSearch, Wand2 } from "lucide-react";
import type { AppActivity } from "@/lib/client";
import { cn } from "@/lib/cn";
import { toApiError } from "@/lib/client";
import { useDash, useQuery } from "@/components/dashboard/context";
import { Btn, Card, EASE, Empty, ErrorNote, PageHeader, Pill, Segmented, Skeleton } from "@/components/dashboard/ui";
import { useApp } from "./context";
import { AccountState, WEB_APP_DATA, fmtInt } from "./parts";
import { PLATFORM_LABEL } from "./results";

type Filter = "all" | "rewrite" | "detect";

export const STATUS: Record<AppActivity["status"], { label: string; tone: "human" | "mixed" | "ai" | "accent" | "neutral" }> = {
  succeeded: { label: "Completed", tone: "human" },
  failed: { label: "Stopped · not charged", tone: "mixed" },
  rejected: { label: "Not started", tone: "neutral" },
  queued: { label: "Queued", tone: "accent" },
  running: { label: "Running", tone: "accent" },
};
const why = (a: AppActivity) => a.error_code === "fidelity_failed" ? "a fact would have changed" : a.error_code === "insufficient_words" ? "no words left" : a.error_code === "capacity_unavailable" ? "service too busy" : a.error_code ? a.error_code.replace(/_/g, " ") : null;

export function ActivityView() {
  const { api, conn } = useApp();
  const { toast } = useDash();
  const [filter, setFilter] = useState<Filter>("all");
  const [more, setMore] = useState<AppActivity[]>([]);
  const [hasMore, setHasMore] = useState<boolean | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const q = useQuery(conn === "ok" ? "app:activity" : null, (signal) => api.activity({ limit: 50 }, { signal }));
  const all = [...(q.data?.data ?? []), ...more];
  const list = all.filter((a) => filter === "all" || a.kind === filter);
  const words = list.reduce((s, a) => s + a.words_used, 0);
  const canMore = hasMore ?? !!q.data?.has_more;

  const loadMore = async () => {
    const last = all.at(-1);
    if (!last) return;
    setLoadingMore(true);
    try { const r = await api.activity({ limit: 50, before: last.id }); setMore((m) => [...m, ...r.data]); setHasMore(!!r.has_more); }
    catch (e) { toast("Couldn't load more", { desc: toApiError(e).message, tone: "warn" }); }
    finally { setLoadingMore(false); }
  };

  return (
    <>
      <PageHeader title="Activity" desc="Every rewrite and check you run: when, which preset, how many words and how it ended. The text itself is never kept." />

      <div className="mb-4 flex gap-3 rounded-[20px] bg-accent-soft/60 p-4 text-[13.5px] leading-relaxed text-ink-2 ring-1 ring-inset ring-accent/15 sm:p-5">
        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-white text-accent shadow-[var(--shadow-card)]"><Lock className="size-4" strokeWidth={1.75} aria-hidden /></span>
        <p>{WEB_APP_DATA} <Link href="/legal/data" className="font-medium text-accent hover:underline">What happens to your text</Link></p>
      </div>

      <AccountState className="mb-4" />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Segmented label="Filter by action" value={filter} onChange={setFilter} options={[{ value: "all", label: "All" }, { value: "rewrite", label: "Rewrites" }, { value: "detect", label: "Checks" }]} />
        {q.data && <p className="text-[12.5px] text-muted tabular-nums sm:ml-auto" aria-live="polite">{list.length} run{list.length === 1 ? "" : "s"} · {fmtInt(words)} words used</p>}
      </div>

      <Card className="overflow-hidden">
        {q.error ? <ErrorNote className="m-4" error={q.error} onRetry={q.reload} />
          : conn !== "ok" ? <Empty icon={ListChecks} title={conn === "loading" ? "Loading…" : "Nothing to show yet"} desc={conn === "offline" ? "Your runs appear here once the service is live." : undefined} />
          : !q.data ? <div className="space-y-3 p-6">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          : list.length === 0 ? <Empty icon={ListChecks} title="Nothing here yet" desc="Runs appear here as soon as you rewrite or check a draft." />
          : (
            <>
              <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_110px_190px] gap-4 border-b border-line px-6 py-2.5 text-[11.5px] font-medium uppercase tracking-[0.06em] text-muted sm:grid">
                <span>Action</span><span>Date</span><span className="text-right">Words used</span><span>Status</span>
              </div>
              <ul className="divide-y divide-line/70">
                <AnimatePresence initial={false}>
                  {list.map((a, i) => {
                    const Icon = a.kind === "rewrite" ? Wand2 : a.kind === "detect" ? ScanSearch : AudioLines;
                    return (
                      <motion.li key={a.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                        transition={{ duration: 0.3, ease: EASE, delay: Math.min(i, 8) * 0.02 }}
                        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3.5 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_110px_190px] sm:gap-4 sm:px-6">
                        <span className="col-start-1 row-start-1 flex min-w-0 items-center gap-3 sm:col-auto sm:row-auto">
                          <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", a.kind === "rewrite" ? "bg-accent-soft text-accent" : a.kind === "detect" ? "bg-[#f1edff] text-violet" : "bg-bg-subtle text-ink-2")}><Icon className="size-4" strokeWidth={1.75} aria-hidden /></span>
                          <span className="min-w-0">
                            <span className="block text-[14px] font-medium text-ink">{a.kind === "rewrite" ? "Rewrite" : a.kind === "detect" ? "Check for AI" : "New voice"}</span>
                            <span className="block truncate text-[12px] text-muted" title={why(a) ?? undefined}>
                              {a.platform ? `${PLATFORM_LABEL[a.platform]} preset` : a.kind === "detect" ? `${fmtInt(a.words)} words scanned` : "Style profile"}
                              {a.status !== "succeeded" && why(a) ? ` · ${why(a)}` : a.duration_ms && a.status === "succeeded" && a.kind !== "voice" ? ` · ${Math.max(1, Math.round(a.duration_ms / 1000))}s` : ""}
                            </span>
                          </span>
                        </span>
                        <span className="col-start-1 row-start-2 pl-12 text-[12.5px] tabular-nums text-muted sm:col-auto sm:row-auto sm:pl-0 sm:text-[13.5px] sm:text-ink-2">{new Date(a.created * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
                        <span className="col-start-2 row-start-1 text-right text-[13.5px] tabular-nums text-ink sm:col-auto sm:row-auto">{fmtInt(a.words_used)} <span className="text-muted sm:hidden">words</span></span>
                        <span className="col-start-2 row-start-2 justify-self-end sm:col-auto sm:row-auto sm:justify-self-start" title={why(a) ?? undefined}>
                          <Pill tone={STATUS[a.status].tone} dot>{STATUS[a.status].label}</Pill>
                        </span>
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ul>
              {canMore && <div className="border-t border-line p-3 text-center"><Btn size="sm" disabled={loadingMore} onClick={() => void loadMore()}>Load more</Btn></div>}
            </>
          )}
      </Card>

      <p className="mt-4 text-center text-[12px] leading-relaxed text-muted">
        Stopped runs (a fact would have changed, or the service was too busy) return nothing and use no words.{" "}
        <Link href="/app" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">Open the editor<ArrowRight className="size-3" strokeWidth={2} aria-hidden /></Link>
      </p>
    </>
  );
}
