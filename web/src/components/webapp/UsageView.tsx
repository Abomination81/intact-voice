"use client";
/** This allowance period's words, from the real account and the metadata-only usage series. */
import Link from "next/link";
import { motion } from "motion/react";
import { useState } from "react";
import { ArrowRight, CalendarClock, ChartColumnStacked, Coins, FileText, ScanSearch, Wand2 } from "lucide-react";
import { usd } from "@/lib/plans";
import { cn } from "@/lib/cn";
import { useQuery } from "@/components/dashboard/context";
import { AnimatedNumber, Card, CardHeader, EASE, Empty, ErrorNote, PageHeader, Pill, Ring, Skeleton, TableWrap, linkBtn, td, th, trCls } from "@/components/dashboard/ui";
import { Legend } from "@/components/dashboard/viz";
import type { AppUsage } from "@/lib/client";
import { useApp } from "./context";
import { useAllowance } from "./allowance";
import { LimitModalHost, openLimitModal } from "./LimitModal";
import { AccountState, NoPlanBanner, UpgradePrompt, fmtInt } from "./parts";
import { PLATFORM_LABEL } from "./results";
import { STATUS } from "./ActivityView";

const C = { rewrite: "var(--accent)", detect: "var(--violet)" };
const DAY = 86_400_000;

export function AppUsageView() {
  const { api, conn } = useApp();
  const a = useAllowance();
  const usage = useQuery(conn === "ok" ? "app:usage" : null, (signal) => api.usage({ signal }));
  const recent = useQuery(conn === "ok" ? "app:activity:8" : null, (signal) => api.activity({ limit: 8 }, { signal }));
  const [now] = useState(() => Date.now());

  if (!a) {
    return (
      <>
        <PageHeader title="Usage" desc="Words used this month, by day and by kind of run." />
        <AccountState />
        {conn === "loading" && <Skeleton className="h-[260px] w-full rounded-[20px]" />}
      </>
    );
  }
  const start = a.account.period_start * 1000, end = a.account.renews * 1000;
  const days = Math.max(1, Math.round((end - start) / DAY));
  const day = Math.min(days, Math.max(1, Math.ceil((now - start) / DAY)));
  const pace = a.used / day;
  const projected = Math.round(pace * days);
  const cap = a.unlimited ? a.account.fair_use?.words ?? 1 : a.total;
  const t = usage.data?.totals;
  const mix = Math.max(1, (t?.rewrite_words ?? 0) + (t?.detect_words ?? 0));

  return (
    <>
      <PageHeader title="Usage" eyebrow={<span className="tabular-nums">{a.periodStart} – {a.resets} · day {day} of {days}</span>}
        desc={<>Words used this month{a.plan ? <> on {a.plan.name}</> : null}. Rewrite counts every word of your draft; Check for AI counts 1 word per 5 it scans. Failed runs count nothing.</>} />
      <NoPlanBanner className="mb-4" />
      <UpgradePrompt className="mb-4" />
      <LimitModalHost />

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader icon={ChartColumnStacked} title="This month" desc={<>Resets {a.resetsLong} · in {Math.max(0, Math.ceil((end - now) / DAY))} days</>} />
          <div className="flex flex-col items-center gap-6 px-5 pb-6 pt-5 sm:flex-row sm:px-6">
            <Ring value={a.ratio} projected={a.hasPlan ? Math.min(1, projected / Math.max(1, cap)) : undefined} size={164} stroke={13}>
              <div>
                <p className="font-display text-[30px] font-semibold leading-none tracking-[-0.03em] tabular-nums">{Math.round(a.ratio * 100)}%</p>
                <p className="mt-1 text-[11.5px] text-muted">{a.unlimited ? "of fair use" : "used"}</p>
              </div>
            </Ring>
            <div className="w-full min-w-0 flex-1">
              <p className="font-display text-[32px] font-semibold leading-none tracking-[-0.03em] text-ink">
                <AnimatedNumber value={a.used} format={fmtInt} />
                <span className="ml-1.5 text-[15px] font-medium tracking-normal text-muted tabular-nums">{a.unlimited ? "words" : `/ ${fmtInt(a.total)} words`}</span>
              </p>
              <dl className="mt-5 grid grid-cols-2 gap-3">
                {[
                  { k: "Left", v: !a.hasPlan ? "—" : a.unlimited ? "Unlimited" : fmtInt(a.left), sub: `until ${a.resets}` },
                  { k: "Daily pace", v: fmtInt(pace), sub: "words / day" },
                  { k: "Projected", v: fmtInt(projected), sub: a.unlimited ? (projected > cap ? "past the fair-use level" : "within fair use") : projected > a.total ? "over your allowance" : "within allowance", warn: projected > cap && a.hasPlan },
                  { k: "Plan", v: a.plan?.name ?? "None", sub: a.hasPlan ? `${a.account.billing ?? "monthly"} · ${a.unlimited ? "unlimited" : `${fmtInt(a.total)} / mo`}` : "choose one in Billing" },
                ].map((s) => (
                  <div key={s.k} className="rounded-2xl bg-bg-subtle/70 p-3">
                    <dt className="text-[11.5px] text-muted">{s.k}</dt>
                    <dd className={cn("mt-0.5 text-[16px] font-semibold tabular-nums", s.warn ? "text-[#92560A]" : "text-ink")}>{s.v}</dd>
                    <dd className="text-[11px] text-muted">{s.sub}</dd>
                  </div>
                ))}
              </dl>
              {a.hasPlan && !a.unlimited && (
                <div className={cn("mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-[12.5px]", a.overWords > 0 ? "bg-[#FEF4E2] text-[#7a4f00]" : "bg-bg-subtle/70 text-muted")}>
                  <span className="inline-flex items-center gap-2 tabular-nums">
                    <Coins className="size-3.5 shrink-0" strokeWidth={1.75} />
                    {a.overWords > 0 ? <>Pay as you go: <b className="font-semibold">{fmtInt(a.overWords)}</b> words over · {usd(a.accrued)} of {usd(a.cap, false)} cap</>
                      : a.enabled ? <>Pay as you go on · {usd(a.rate)} per 1,000 past your allowance, up to {usd(a.cap, false)}</>
                      : <>Pay as you go off · runs pause at 100% until {a.resets}</>}
                  </span>
                  <button type="button" onClick={() => openLimitModal("payg")} className="font-medium text-accent hover:underline">{a.enabled ? "Change cap" : "Options"}</button>
                </div>
              )}
              {a.unlimited && <p className="mt-3 rounded-2xl bg-bg-subtle/70 px-3 py-2.5 text-[12px] leading-relaxed text-muted">Fair use: past {fmtInt(a.account.fair_use?.words ?? 0)} words in a month, runs keep going at the lowest queue priority; at {fmtInt(a.account.fair_use?.pause_at ?? 0)} they pause until the reset.</p>}
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Rewrite vs Check for AI" desc="How this month's words were used" />
          <div className="px-5 pb-6 pt-5 sm:px-6">
            {usage.error ? <ErrorNote error={usage.error} onRetry={usage.reload} /> : !t ? <Skeleton className="h-[150px] w-full" /> : (
              <>
                <div className="flex h-3 overflow-hidden rounded-full bg-black/[.06]" aria-hidden>
                  <motion.div className="h-full" style={{ background: C.rewrite }} initial={{ width: 0 }} animate={{ width: `${(t.rewrite_words / mix) * 100}%` }} transition={{ duration: 1, ease: EASE }} />
                  <motion.div className="h-full" style={{ background: C.detect }} initial={{ width: 0 }} animate={{ width: `${(t.detect_words / mix) * 100}%` }} transition={{ duration: 1, ease: EASE, delay: 0.15 }} />
                </div>
                <ul className="mt-5 space-y-4">
                  <li className="flex items-start gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent"><Wand2 className="size-4" strokeWidth={1.75} /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2"><p className="text-[13.5px] font-medium text-ink">Rewrite</p><p className="text-[15px] font-semibold tabular-nums text-ink"><AnimatedNumber value={t.rewrite_words} format={fmtInt} /></p></div>
                      <p className="text-[12px] text-muted">1 word for every word of your draft · {Math.round((t.rewrite_words / mix) * 100)}% of usage</p>
                    </div>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#f1edff] text-violet"><ScanSearch className="size-4" strokeWidth={1.75} /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2"><p className="text-[13.5px] font-medium text-ink">Check for AI</p><p className="text-[15px] font-semibold tabular-nums text-ink"><AnimatedNumber value={t.detect_words} format={fmtInt} /></p></div>
                      <p className="text-[12px] text-muted tabular-nums">{fmtInt(t.detect_scanned)} words scanned ÷ 5 · {Math.round((t.detect_words / mix) * 100)}% of usage</p>
                    </div>
                  </li>
                </ul>
                <p className="mt-5 rounded-xl bg-bg-subtle/70 px-3 py-2.5 text-[12px] leading-relaxed text-muted tabular-nums">{fmtInt(t.runs)} run{t.runs === 1 ? "" : "s"} this month{t.failed ? `, ${fmtInt(t.failed)} stopped or refused (no words used)` : ""}. Checking a 1,000-word draft uses 200 words.</p>
              </>
            )}
          </div>
        </Card>
      </div>

      <DailyBars usage={usage.data} error={!!usage.error} />

      <Card className="mt-4">
        <CardHeader icon={FileText} title="Recent activity" desc="Word counts only. Your text is deleted after each job." action={<Link href="/app/activity" className={linkBtn("ghost", "sm")}>All activity<ArrowRight strokeWidth={1.75} /></Link>} />
        <div className="mt-3">
          {recent.data && !recent.data.data.length ? <Empty icon={FileText} title="No runs yet this month" desc="Runs appear here as soon as you rewrite or check a draft." /> : (
            <TableWrap>
              <thead><tr><th className={th}>Date</th><th className={th}>Type</th><th className={th}>Preset</th><th className={cn(th, "text-right")}>Words used</th><th className={th}>Status</th></tr></thead>
              <tbody>
                {(recent.data?.data ?? []).map((r) => (
                  <tr key={r.id} className={trCls}>
                    <td className={cn(td, "text-[12.5px] text-muted")}>{new Date(r.created * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</td>
                    <td className={td}>{r.kind === "rewrite" ? <Pill tone="accent">Rewrite</Pill> : r.kind === "detect" ? <Pill tone="violet">Check</Pill> : <Pill>Voice</Pill>}</td>
                    <td className={td}>{r.platform ? PLATFORM_LABEL[r.platform] : "—"}</td>
                    <td className={cn(td, "text-right font-medium text-ink")}>{fmtInt(r.words_used)}</td>
                    <td className={td}><Pill tone={STATUS[r.status].tone} dot>{STATUS[r.status].label}</Pill></td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </div>
      </Card>
    </>
  );
}

function DailyBars({ usage, error }: { usage: AppUsage | undefined; error: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const days = usage?.data ?? [];
  const max = Math.max(1, ...days.map((d) => d.allowance_words)) * 1.1;
  const h = hover !== null ? days[hover] : null;
  const label = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return (
    <Card className="mt-4">
      <CardHeader icon={CalendarClock} title="Daily usage" desc={usage ? `${label(usage.period_start)} – ${label(usage.period_end)}` : "This allowance period"}
        action={<Legend items={[{ label: "Rewrite", color: C.rewrite }, { label: "Check for AI (÷5)", color: C.detect }]} />} />
      <div className="px-5 pb-5 pt-4 sm:px-6">
        {error ? <p className="text-[13px] text-muted">Couldn&apos;t load the daily series.</p> : !usage ? <Skeleton className="h-[200px] w-full" /> : (
          <>
            <div className="mb-3 h-5 text-[12.5px] tabular-nums text-muted" aria-live="polite">
              {h ? (h.date > today ? <>{label(h.date)} · upcoming</> : <><span className="font-medium text-ink">{label(h.date)}</span> · {fmtInt(h.allowance_words)} words ({fmtInt(h.rewrite_words)} rewrite, {fmtInt(h.detect_words)} check) · {h.runs} run{h.runs === 1 ? "" : "s"}</>) : "Hover or focus a day for details"}
            </div>
            <div className="flex h-[180px] items-end gap-[3px] sm:gap-[6px]" onMouseLeave={() => setHover(null)}>
              {days.map((d, i) => {
                const future = d.date > today;
                return (
                  <button key={d.date} type="button" aria-label={`${label(d.date)}: ${future ? "upcoming" : `${fmtInt(d.allowance_words)} words`}`}
                    onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                    className={cn("relative flex h-full flex-1 flex-col justify-end rounded-t-[5px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent", hover !== null && hover !== i && "opacity-60")}>
                    {future ? <span className="block h-[6%] w-full rounded-[4px] border border-dashed border-line-strong" /> : (
                      <>
                        <motion.span className="block w-full rounded-t-[5px]" style={{ background: C.detect }} initial={{ height: 0 }} animate={{ height: `${(d.detect_words / max) * 100}%` }} transition={{ duration: 0.8, delay: i * 0.015, ease: EASE }} />
                        <motion.span className="block w-full rounded-b-[2px]" style={{ background: C.rewrite }} initial={{ height: 0 }} animate={{ height: `${(d.rewrite_words / max) * 100}%` }} transition={{ duration: 0.8, delay: i * 0.015, ease: EASE }} />
                        {d.allowance_words === 0 && <span className="block h-[2px] w-full rounded-full bg-black/[.06]" />}
                      </>
                    )}
                    {d.date === today && <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] font-semibold text-accent">Today</span>}
                  </button>
                );
              })}
            </div>
            {days.length > 0 && (
              <div className="mt-2.5 flex justify-between text-[11px] text-muted tabular-nums">
                <span>{label(days[0].date)}</span>{days.length > 2 && <span>{label(days[Math.floor(days.length / 2)].date)}</span>}<span>{label(days.at(-1)!.date)}</span>
              </div>
            )}
          </>
        )}
      </div>
    </Card>
  );
}
