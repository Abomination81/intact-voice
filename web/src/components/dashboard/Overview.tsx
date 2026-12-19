"use client";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { ArrowRight, BellRing, Check, Gauge as GaugeIcon, KeyRound, Megaphone, MessageSquareText, ScrollText, ShieldCheck, Sparkles, Timer, Wallet, Webhook, AudioLines, Terminal } from "lucide-react";
import { AreaChart } from "@/components/charts/Charts";
import { brand } from "@/lib/brand";
import { cn } from "@/lib/cn";
import { useDash, useQuery, userLabel } from "./context";
import { ENDPOINT_PATHS, PLAN_LABEL, SERIES, addDays, announcements, change, dateLabel, dayLabel, dayWords, fmt, median, sumBy, timeLabel, today } from "./data";
import { Card, CardHeader, EASE, Empty, ErrorNote, MethodPill, PageHeader, Pill, Ring, Segmented, Skeleton, SkeletonRows, StatusPill, TableWrap, linkBtn, td, th, trCls } from "./ui";
import { KpiTile, Legend } from "./viz";

export function Overview() {
  const { api, env, user, workspace } = useDash();
  const [range, setRange] = useState<"14d" | "30d">("30d");
  const end = today();
  const daily = useQuery(`daily:${env}:${end}`, (signal) => api.usageDaily({ start: addDays(end, -59), end }, { signal }));
  const recent = useQuery(`recent:${env}`, (signal) => api.requests({ limit: 7, env }, { signal }));
  const jobs = useQuery("jobs", (signal) => api.jobs({ limit: 50 }, { signal }));
  const me = userLabel(user);

  const all = daily.data?.data ?? [];
  const cur = all.slice(-30), prev = all.slice(-60, -30);
  const rows = range === "30d" ? cur : cur.slice(-14);
  const rewriteJobs = (jobs.data?.data ?? []).filter((j) => j.type === "rewrite" && (j.status === "succeeded" || j.status === "failed"));
  const fidelityFails = rewriteJobs.filter((j) => j.error?.code === "fidelity_failed").length;
  const durations = rewriteJobs.filter((j) => j.status === "succeeded" && j.completed).map((j) => (j.completed! - j.created) * 1000);
  const b = workspace?.balance;
  const balance = b ? b.plan_words : 0;
  const allowance30 = sumBy(cur, (d) => d.allowance_words);
  const dailyRate = allowance30 / 30;
  // Words left at the end of each day, reconstructed from today's balance and the words used since.
  const balanceSeries = cur.map((_, i) => balance + sumBy(cur.slice(i + 1), (d) => d.allowance_words));

  return (
    <>
      <PageHeader
        eyebrow={<span className="tabular-nums">Last 30 days · {env === "test" ? "test mode" : "live"}</span>}
        title={<>Welcome back, {me.first}</>}
        desc={<>Here’s how {workspace?.name ?? "your workspace"} is using the {brand.name} Rewrite and Detect APIs.</>}
        actions={<>
          <Link href="/dashboard/playground" className={linkBtn("secondary")}><Terminal strokeWidth={1.75} />Playground</Link>
          <Link href="/dashboard/keys?new=1" className={linkBtn("primary")}><KeyRound strokeWidth={1.75} />Create key</Link>
        </>}
      />

      {daily.error && <ErrorNote error={daily.error} onRetry={daily.reload} className="mb-4" />}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-5">
        <KpiTile label="Words" icon={MessageSquareText} value={sumBy(cur, dayWords)} format={fmt.compact} delta={sumBy(prev, dayWords) ? change(sumBy(cur, dayWords), sumBy(prev, dayWords)) : undefined} series={cur.map(dayWords)} foot={env === "test" ? "Test traffic is never billed" : "vs previous 30 days"} />
        <KpiTile label="Requests" icon={Sparkles} value={sumBy(cur, (d) => d.requests)} format={fmt.int} delta={sumBy(prev, (d) => d.requests) ? change(sumBy(cur, (d) => d.requests), sumBy(prev, (d) => d.requests)) : undefined} series={cur.map((d) => d.requests)} color="var(--violet)" foot="Rewrite, detect and voices" />
        <KpiTile label="Fidelity pass" icon={ShieldCheck} value={rewriteJobs.length ? 1 - fidelityFails / rewriteJobs.length : 1} format={(v) => rewriteJobs.length ? fmt.pct(v, 1) : "—"} color="var(--human)"
          foot={rewriteJobs.length ? `${rewriteJobs.length} recent rewrite jobs` : "No rewrite jobs yet"} />
        <KpiTile label="Rewrite time p50" icon={Timer} value={median(durations)} format={(v) => durations.length ? fmt.ms(v) : "—"} color="var(--mixed)" foot="Job queued → succeeded" />
        <KpiTile label="Words left" icon={Wallet} value={balance} format={fmt.compact} series={cur.length ? balanceSeries : undefined} color="var(--ink)" className="col-span-2 md:col-span-1"
          foot={workspace?.plan === "none" ? <>No plan yet</> : dailyRate > 0 ? <>≈ {Math.floor(balance / dailyRate)} days at the live 30-day pace</> : <>This month&apos;s plan allowance</>} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Words per day" desc={env === "test" ? "Test-mode words are never billed, so they show as zero" : "Rewrite words vs Detect words billed"}
            action={<Segmented label="Chart range" size="sm" value={range} onChange={setRange} options={[{ value: "14d", label: "14d" }, { value: "30d", label: "30d" }]} />} />
          <div className="px-5 pb-2 pt-4 sm:px-6">
            <div className="mb-4 flex flex-wrap items-end gap-x-8 gap-y-2">
              <div>
                <p className="text-[12px] text-muted">Rewrite</p>
                <p className="font-display text-[22px] font-semibold tracking-[-0.02em] tabular-nums">{fmt.compact(sumBy(rows, (d) => d.rewrite_words))}</p>
              </div>
              <div>
                <p className="text-[12px] text-muted">Detect</p>
                <p className="font-display text-[22px] font-semibold tracking-[-0.02em] tabular-nums text-ink-2">{fmt.compact(sumBy(rows, (d) => d.detect_words))}</p>
              </div>
              <div>
                <p className="text-[12px] text-muted">Requests</p>
                <p className="font-display text-[22px] font-semibold tracking-[-0.02em] tabular-nums text-ink-2">{fmt.int(sumBy(rows, (d) => d.requests))}</p>
              </div>
              <Legend className="ml-auto" items={[{ label: "Rewrite", color: SERIES.rewrite }, { label: "Detect", color: SERIES.detect, dashed: true }]} />
            </div>
            {rows.length ? (
              <>
                <AreaChart key={range + env + rows.length} series={rows.map((d) => d.rewrite_words)} labels={rows.map((d) => dayLabel(d.date))} height={232} format={fmt.int}
                  secondary={{ values: rows.map((d) => d.detect_words), color: SERIES.detect, label: "Detect" }} />
                <div className="mt-2 flex justify-between pb-3 text-[11px] text-muted tabular-nums">
                  <span>{dayLabel(rows[0].date)}</span><span>{dayLabel(rows[Math.floor(rows.length / 2)].date)}</span><span>{dayLabel(rows.at(-1)!.date)}</span>
                </div>
              </>
            ) : <Skeleton className="mb-5 h-[232px] w-full" />}
          </div>
        </Card>

        <PlanCard dailyRate={dailyRate} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Recent requests" desc={`Latest ${env} requests to the API and the Playground`}
            action={<Link href="/dashboard/logs" className={linkBtn("ghost", "sm")}>View all<ArrowRight strokeWidth={1.75} /></Link>} />
          <div className="mt-3">
            {recent.error ? <ErrorNote error={recent.error} onRetry={recent.reload} className="mx-5 mb-5" /> : recent.data && !recent.data.data.length ? (
              <Empty icon={ScrollText} title="No requests yet" desc={env === "test" ? "Run something in the Playground or call the API with a test key." : "Requests made with a live key show up here."}
                action={<Link href="/dashboard/playground" className={linkBtn("primary", "sm")}>Open Playground</Link>} />
            ) : (
              <TableWrap>
                <thead><tr><th className={th}>Time</th><th className={th}>Endpoint</th><th className={th}>Status</th><th className={cn(th, "text-right")}>Words</th><th className={cn(th, "text-right")}>Latency</th></tr></thead>
                <tbody>
                  {!recent.data ? <SkeletonRows rows={5} cols={5} /> : recent.data.data.map((r, i) => (
                    <motion.tr key={r.id} className={trCls} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.05, duration: 0.4, ease: EASE }}>
                      <td className={cn(td, "font-mono text-[12.5px] text-muted")}>{timeLabel(r.created)}</td>
                      <td className={td}><Link href={`/dashboard/logs?id=${r.id}`} className="inline-flex items-center gap-2 hover:text-accent"><MethodPill method={r.method} /><span className="font-mono text-[12.5px] text-ink">{ENDPOINT_PATHS[r.endpoint]?.path ?? r.path}</span></Link></td>
                      <td className={td}><StatusPill status={r.status} /></td>
                      <td className={cn(td, "text-right")}>{r.words_billed ? fmt.int(r.words_billed) : "—"}</td>
                      <td className={cn(td, "text-right")}>{fmt.ms(r.duration_ms)}</td>
                    </motion.tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </div>
        </Card>

        <div className="grid gap-4">
          <Quickstart hasRequests={!!recent.data?.data.length || rewriteJobs.length > 0} />
        </div>
      </div>

      <Card className="mt-4">
        <CardHeader icon={Megaphone} title="What’s new" desc="Product updates for API customers" action={<Link href="/docs/changelog" className={linkBtn("ghost", "sm")}>Changelog<ArrowRight strokeWidth={1.75} /></Link>} />
        <div className="grid gap-px p-5 pt-4 sm:grid-cols-3 sm:p-6 sm:pt-4">
          {announcements.map((a) => (
            <Link key={a.title} href={a.href} className="group rounded-2xl p-3 transition-colors hover:bg-bg-subtle sm:p-4">
              <div className="flex items-center gap-2">
                <Pill tone={a.tag === "New" ? "accent" : a.tag === "API" ? "violet" : "neutral"}>{a.tag}</Pill>
                <span className="text-[12px] text-muted">{a.date}</span>
              </div>
              <p className="mt-2.5 text-[14px] font-medium leading-snug text-ink group-hover:text-accent">{a.title}</p>
              <p className="mt-1 text-[13px] leading-relaxed text-muted">{a.body}</p>
            </Link>
          ))}
        </div>
      </Card>
    </>
  );
}

function PlanCard({ dailyRate }: { dailyRate: number }) {
  const { workspace, workspaceError, refreshWorkspace } = useDash();
  if (!workspace) {
    return (
      <Card>
        <CardHeader icon={GaugeIcon} title="Plan usage" desc="Loading…" />
        <div className="p-5 sm:p-6">{workspaceError ? <ErrorNote error={workspaceError} onRetry={() => void refreshWorkspace()} /> : <Skeleton className="h-[148px] w-full" />}</div>
      </Card>
    );
  }
  const b = workspace.balance;
  const total = b.plan_words_total;
  const usedWords = b.plan_words_used;
  const used = total ? usedWords / total : 0;
  const remaining = b.plan_words;
  const daysLeft = dailyRate > 0 ? Math.floor(remaining / dailyRate) : null;
  const ov = workspace.overage;
  return (
    <Card>
      <CardHeader icon={GaugeIcon} title="Plan usage" desc={workspace.plan === "none" ? <>No plan yet · <Link href="/dashboard/billing" className="text-accent hover:underline">choose one</Link></> : <>{PLAN_LABEL[workspace.plan]} · {fmt.compact(total)} words a month</>} />
      <div className="flex flex-col items-center gap-5 px-5 pb-5 pt-5 sm:flex-row lg:flex-col xl:flex-row sm:px-6">
        <Ring value={used}>
          <div>
            <p className="font-display text-[28px] font-semibold leading-none tracking-[-0.03em] tabular-nums">{Math.round(used * 100)}%</p>
            <p className="mt-1 text-[11.5px] text-muted">of plan used</p>
          </div>
        </Ring>
        <dl className="w-full space-y-2.5 text-[13px]">
          {[
            ["Used", fmt.compact(usedWords), "var(--accent)"],
            ["Left", fmt.compact(b.plan_words), "var(--human)"],
            ["Pay as you go", ov.enabled ? `${fmt.compact(ov.words_over)} · ${fmt.usd(ov.accrued_usd)}` : "Off", "var(--ink)"],
          ].map(([k, v, c]) => (
            <div key={k} className="flex items-center justify-between gap-3">
              <dt className="inline-flex items-center gap-2 text-muted"><span className="size-2 rounded-full" style={{ background: c }} />{k}</dt>
              <dd className="font-medium tabular-nums text-ink">{v}</dd>
            </div>
          ))}
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted">Resets</dt><dd className="font-medium tabular-nums text-ink">{dateLabel(workspace.plan_renews)}</dd>
          </div>
        </dl>
      </div>
      {daysLeft !== null && daysLeft < 30 && (
        <div className="mx-5 mb-5 rounded-2xl bg-[#fff8eb] p-3.5 ring-1 ring-inset ring-mixed/20 sm:mx-6">
          <p className="flex items-start gap-2 text-[12.5px] leading-relaxed text-[#7a4f00]">
            <BellRing className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} />
            <span>At the last 30 days’ live pace your words last about <b className="font-semibold">{daysLeft} more days</b>.{ov.enabled ? ` Then pay as you go takes over, up to your ${fmt.usd(ov.cap_usd)} monthly cap.` : " Then requests stop with 402 (pay as you go is off)."}</span>
          </p>
          <div className="mt-2.5 flex gap-2 pl-5">
            <Link href="/dashboard/usage" className="text-[12.5px] font-medium text-[#7a4f00] underline-offset-2 hover:underline">See usage</Link>
            <span className="text-mixed">·</span>
            <Link href="/dashboard/billing" className="text-[12.5px] font-medium text-[#7a4f00] underline-offset-2 hover:underline">Plans</Link>
          </div>
        </div>
      )}
    </Card>
  );
}

function Quickstart({ hasRequests }: { hasRequests: boolean }) {
  const { api, env } = useDash();
  const keys = useQuery("qs:keys", (signal) => api.keys({ signal }));
  const voices = useQuery(`qs:voices:${env}`, (signal) => api.voices({ signal }));
  const hooks = useQuery("qs:hooks", (signal) => api.webhooks({ signal }));
  const steps = [
    { id: "key", title: "Create an API key", desc: "Test keys are never billed; live keys use your plan’s words.", href: "/dashboard/keys?new=1", icon: KeyRound, done: !!keys.data?.data.some((k) => !k.revoked) },
    { id: "call", title: "Make your first call", desc: "Try /rewrite in the Playground, then copy the code.", href: "/dashboard/playground", icon: Terminal, done: hasRequests },
    { id: "voice", title: "Create a voice", desc: "Upload 2 to 50 samples from one writer.", href: "/dashboard/voices?new=1", icon: AudioLines, done: !!voices.data?.data.length },
    { id: "hook", title: "Set a webhook", desc: "Get notified when async jobs finish.", href: "/dashboard/settings#webhooks", icon: Webhook, done: !!hooks.data?.data.length },
  ];
  const n = steps.filter((s) => s.done).length;
  return (
    <Card>
      <CardHeader title="Quickstart" desc={<span className="tabular-nums">{n} of {steps.length} complete</span>}
        action={<span className="text-[12px] font-medium tabular-nums text-muted">{Math.round((n / steps.length) * 100)}%</span>} />
      <div className="mx-5 mt-3 h-1.5 overflow-hidden rounded-full bg-black/[.06] sm:mx-6">
        <motion.div className="h-full rounded-full bg-ink" animate={{ width: `${(n / steps.length) * 100}%` }} transition={{ duration: 0.6, ease: EASE }} />
      </div>
      <ul className="p-3 pt-3 sm:p-4">
        {steps.map((s) => (
          <li key={s.id}>
            <Link href={s.href} className="group flex items-start gap-3 rounded-2xl p-2.5 transition-colors hover:bg-bg-subtle">
              <span aria-label={s.done ? "Done" : "Not done"}
                className={cn("relative mt-0.5 grid size-[22px] shrink-0 place-items-center rounded-full transition-colors", s.done ? "bg-human text-white" : "bg-white text-transparent ring-1 ring-inset ring-line-strong")}>
                <AnimatePresence initial={false}>
                  {s.done && (
                    <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 600, damping: 26 }}>
                      <Check className="size-3.5" strokeWidth={3} />
                    </motion.span>
                  )}
                </AnimatePresence>
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("block text-[13.5px] font-medium transition-colors", s.done ? "text-muted line-through decoration-line-strong" : "text-ink group-hover:text-accent")}>{s.title}</span>
                <span className="mt-0.5 block text-[12.5px] leading-snug text-muted">{s.desc}</span>
              </span>
              <ArrowRight className="mt-1 size-4 shrink-0 text-muted opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" strokeWidth={1.75} />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
