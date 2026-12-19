"use client";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { BellRing, Braces, CalendarRange, CircleAlert, Download, Gauge as GaugeIcon, KeyRound, LoaderCircle, Mail, Plus, Route, Timer, Trash2 } from "lucide-react";
import { AreaChart, Bars, Meter } from "@/components/charts/Charts";
import { toApiError, type UsageDay } from "@/lib/client";
import { cn } from "@/lib/cn";
import { useDash, useQuery } from "./context";
import { ENDPOINT_PATHS, PLAN_LABEL, SERIES, addDays, dayErrors, dayLabel, dayWords, daysBetween, fmt, isoDay, median, sumBy, today } from "./data";
import { AnimatedNumber, Btn, Card, CardHeader, EASE, ErrorNote, Pill, PageHeader, Segmented, Skeleton, Slider, Switch, TableWrap, inputBase, linkBtn, td, th, trCls } from "./ui";
import { Legend, QuotaChart } from "./viz";

type Range = "7d" | "30d" | "90d" | "custom";
const RANGE_DAYS: Record<Exclude<Range, "custom">, number> = { "7d": 7, "30d": 30, "90d": 90 };

export function UsageView() {
  const { api, env, toast, workspace } = useDash();
  const [range, setRange] = useState<Range>("30d");
  const [metric, setMetric] = useState<"words" | "allowance" | "requests">("requests");
  const end0 = today();
  const [custom, setCustom] = useState({ start: addDays(end0, -29), end: end0 });
  const { start, end } = range === "custom" ? custom : { start: addDays(end0, -(RANGE_DAYS[range] - 1)), end: end0 };
  const validRange = /^\d{4}-\d{2}-\d{2}$/.test(start) && /^\d{4}-\d{2}-\d{2}$/.test(end) && start <= end && daysBetween(start, end) <= 366;
  const rk = validRange ? `${env}:${start}:${end}` : null;
  const daily = useQuery(rk && `usage:daily:${rk}`, (signal) => api.usageDaily({ start, end }, { signal }));
  const byEndpoint = useQuery(rk && `usage:ep:${start}:${end}`, (signal) => api.usage({ start, end, group_by: "endpoint" }, { signal }));
  const byKey = useQuery(rk && `usage:key:${start}:${end}`, (signal) => api.usage({ start, end, group_by: "key" }, { signal }));
  const keys = useQuery("usage:keys", (signal) => api.keys({ signal }));
  const rows = daily.data?.data ?? [];
  const label = range === "custom" ? `${dayLabel(start)} to ${dayLabel(end)}` : `Last ${RANGE_DAYS[range]} days`;

  const words = sumBy(rows, dayWords);
  const allowance = sumBy(rows, (d) => d.allowance_words);
  const requests = sumBy(rows, (d) => d.requests);

  const exportCsv = () => {
    if (!rows.length) return;
    const header = "date,requests,rewrite_words,detect_words,allowance_words,rewrite_p50_ms,rewrite_p95_ms,detect_p50_ms,detect_p95_ms,errors_422,errors_429,errors_4xx,errors_5xx";
    const lines = rows.map((d) => [d.date, d.requests, d.rewrite_words, d.detect_words, d.allowance_words, d.rewrite_p50_ms, d.rewrite_p95_ms, d.detect_p50_ms, d.detect_p95_ms, d.errors_422, d.errors_429, d.errors_4xx, d.errors_5xx].join(","));
    const blob = new Blob([[header, ...lines].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `usage-${env}-${start}-${end}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("CSV exported", { desc: `${rows.length} days · ${env} mode` });
  };

  const barData = rows.map((d) => ({
    label: d.date,
    parts: metric === "requests"
      ? [{ value: d.requests - dayErrors(d), color: SERIES.rewrite }, { value: dayErrors(d), color: "var(--ai)" }]
      : metric === "allowance"
        ? [{ value: d.rewrite_words, color: SERIES.rewrite }, { value: Math.ceil(d.detect_words * 0.2), color: SERIES.detect }]
        : [{ value: d.rewrite_words, color: SERIES.rewrite }, { value: d.detect_words, color: SERIES.detect }],
  }));

  return (
    <>
      <PageHeader title="Usage" desc="Words, allowance and requests by day, endpoint and API key, straight from the request log."
        actions={<>
          <Btn onClick={exportCsv} disabled={!rows.length}><Download strokeWidth={1.75} />Export CSV</Btn>
          <Link href="/docs/api/usage" className={linkBtn("secondary")}><Braces strokeWidth={1.75} />Usage API</Link>
        </>} />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented label="Time range" value={range} onChange={setRange}
          options={[{ value: "7d", label: "7d" }, { value: "30d", label: "30d" }, { value: "90d", label: "90d" }, { value: "custom", label: <><CalendarRange className="size-3.5" strokeWidth={1.75} />Custom</> }]} />
        <AnimatePresence initial={false}>
          {range === "custom" && (
            <motion.div initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }} transition={{ duration: 0.25, ease: EASE }} className="flex items-center gap-2">
              <input type="date" aria-label="Start date" value={custom.start} max={custom.end} onChange={(e) => setCustom((c) => ({ ...c, start: e.target.value }))} className={cn(inputBase, "h-9 w-[150px] bg-white px-3 text-[13px]")} />
              <span className="text-muted">→</span>
              <input type="date" aria-label="End date" value={custom.end} min={custom.start} max={end0} onChange={(e) => setCustom((c) => ({ ...c, end: e.target.value }))} className={cn(inputBase, "h-9 w-[150px] bg-white px-3 text-[13px]")} />
            </motion.div>
          )}
        </AnimatePresence>
        <span className="text-[12.5px] text-muted sm:ml-auto">{validRange ? label : "Pick a start date before the end date (max 1 year)"} · {env} · UTC</span>
      </div>

      {daily.error && <ErrorNote error={daily.error} onRetry={daily.reload} className="mb-4" />}

      <Card className="grid grid-cols-2 overflow-hidden lg:grid-cols-4">
        {[
          { label: "Words processed", v: words, f: fmt.compact },
          { label: "Allowance used", v: allowance, f: fmt.compact },
          { label: "Requests", v: requests, f: fmt.int },
          { label: "Pay as you go this period", v: workspace?.overage.accrued_usd ?? 0, f: fmt.usd },
        ].map((st, i) => (
          <div key={st.label} className={cn("min-w-0 border-line p-4 sm:p-5", i < 2 && "border-b lg:border-b-0", i % 2 === 0 && "border-r", i === 1 && "lg:border-r", i === 3 && "border-r-0")}>
            <p className="text-[12.5px] text-muted">{st.label}</p>
            <p className="mt-1 font-display text-[22px] font-semibold tracking-[-0.025em] text-ink sm:text-[26px]">{daily.data ? <AnimatedNumber value={st.v} format={st.f} /> : <Skeleton className="mt-1 h-7 w-24" />}</p>
          </div>
        ))}
      </Card>
      {env === "test" && <p className="mt-2 text-[12px] text-muted">Test-mode requests are never billed, so words and allowance stay at zero; request counts, latency and errors are real.</p>}

      <Card className="mt-4">
        <CardHeader icon={Route} title={metric === "requests" ? "Requests per day" : "By endpoint"} desc={metric === "allowance" ? "Rewrite = 1 word per word · Detect = 1 word per 5 scanned · Voices not billed" : metric === "requests" ? "Successful vs error responses" : "Words billed, stacked per day"}
          action={<Segmented size="sm" label="Metric" value={metric} onChange={setMetric} options={[{ value: "requests", label: "Requests" }, { value: "words", label: "Words" }, { value: "allowance", label: "Allowance" }]} />} />
        <div className="px-5 pb-5 pt-4 sm:px-6">
          <Legend className="mb-6" items={metric === "requests"
            ? [{ label: "2xx", color: SERIES.rewrite }, { label: "Errors", color: "var(--ai)" }]
            : [{ label: "/rewrite", color: SERIES.rewrite }, { label: "/detect", color: SERIES.detect }]} />
          {rows.length ? (
            <>
              <Bars key={rk + metric} data={barData} height={220} className={cn(rows.length > 40 ? "gap-[1px]! sm:gap-[2px]!" : rows.length > 20 ? "gap-[3px]! sm:gap-[6px]!" : "gap-1.5! sm:gap-3!")} />
              <div className="mt-2.5 flex justify-between text-[11px] text-muted tabular-nums">
                <span>{dayLabel(rows[0].date)}</span><span>{dayLabel(rows[Math.floor(rows.length / 2)].date)}</span><span>{dayLabel(rows.at(-1)!.date)}</span>
              </div>
            </>
          ) : <Skeleton className="h-[220px] w-full" />}
        </div>
      </Card>

      <QuotaCard />

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Breakdown by endpoint" desc={`${label} · ${env}`} />
          <div className="mt-3">
            {byEndpoint.error ? <ErrorNote error={byEndpoint.error} onRetry={byEndpoint.reload} className="mx-5 mb-5" /> : (
              <BreakdownTable loading={!byEndpoint.data} empty={`No ${env} requests in this range.`}
                rows={(byEndpoint.data?.data ?? []).map((u) => {
                  const ep = ENDPOINT_PATHS[u.bucket];
                  return { id: u.bucket, color: ep?.color ?? SERIES.other, requests: u.requests, words: u.words, credits: u.allowance_words,
                    label: <span className="inline-flex items-center gap-2"><span className={cn("font-mono text-[11px] font-semibold", ep?.method === "GET" ? "text-human" : "text-accent")}>{ep?.method ?? "—"}</span><span className="font-mono text-[12.5px] text-ink">{ep?.path ?? u.bucket}</span></span> };
                })} />
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Breakdown by API key" desc={`${label} · ${env}`} action={<Link href="/dashboard/keys" className={linkBtn("ghost", "sm")}><KeyRound strokeWidth={1.75} />Manage keys</Link>} />
          <div className="mt-3">
            {byKey.error ? <ErrorNote error={byKey.error} onRetry={byKey.reload} className="mx-5 mb-5" /> : (
              <BreakdownTable loading={!byKey.data} empty={`No ${env} key traffic in this range.`}
                rows={(byKey.data?.data ?? []).map((u) => {
                  const k = keys.data?.data.find((x) => x.id === u.bucket);
                  return { id: u.bucket, color: "var(--accent)", requests: u.requests, words: u.words, credits: u.allowance_words, dim: !!k?.revoked,
                    label: <span><span className="block font-medium text-ink">{u.bucket === "dashboard" ? "Dashboard Playground" : k?.name ?? "Deleted key"}</span><span className="block font-mono text-[11.5px] text-muted">{u.bucket === "dashboard" ? "signed-in user" : k?.prefix ?? u.bucket}</span></span> };
                })} />
            )}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <LatencyPanel rows={rows} rk={rk ?? ""} />
        <ErrorPanel rows={rows} rk={rk ?? ""} />
      </div>

      <AlertsCard />
    </>
  );
}

type BRow = { id: string; label: React.ReactNode; color: string; requests: number; words: number; credits: number; dim?: boolean };
function BreakdownTable({ rows, loading, empty }: { rows: BRow[]; loading: boolean; empty: string }) {
  const total = sumBy(rows, (r) => r.credits);
  const totalReq = sumBy(rows, (r) => r.requests);
  if (!loading && !rows.length) return <p className="px-5 pb-6 pt-2 text-[13px] text-muted sm:px-6">{empty}</p>;
  return (
    <TableWrap>
      <thead><tr><th className={th}>Name</th><th className={cn(th, "text-right")}>Requests</th><th className={cn(th, "text-right")}>Words</th><th className={cn(th, "text-right")}>Allowance</th><th className={cn(th, "w-[22%]")}>Share</th></tr></thead>
      <tbody>
        {loading && <tr><td className={td} colSpan={5}><Skeleton className="h-4 w-full" /></td></tr>}
        {[...rows].sort((a, b) => b.credits - a.credits || b.requests - a.requests).map((r) => {
          const share = total ? r.credits / total : totalReq ? r.requests / totalReq : 0;
          return (
            <tr key={r.id} className={cn(trCls, r.dim && "opacity-55")}>
              <td className={td}><span className="inline-flex items-center gap-2"><span className="size-2 shrink-0 rounded-[3px]" style={{ background: r.color }} />{r.label}</span></td>
              <td className={cn(td, "text-right")}><AnimatedNumber value={r.requests} /></td>
              <td className={cn(td, "text-right")}>{r.words ? <AnimatedNumber value={r.words} format={fmt.compact} /> : "—"}</td>
              <td className={cn(td, "text-right")}>{r.credits ? <AnimatedNumber value={r.credits} format={fmt.compact} /> : <span className="text-muted">0</span>}</td>
              <td className={td}><div className="flex items-center gap-2"><Meter value={share} color={r.color} className="min-w-[60px]" /><span className="w-10 text-right text-[12px] text-muted">{fmt.pct(share, 0)}</span></div></td>
            </tr>
          );
        })}
      </tbody>
    </TableWrap>
  );
}

/** The billing period ending at `plan_renews` (one month long); falls back to the calendar month. */
function billingPeriod(renewsUnix: number | undefined, end: string) {
  const r = renewsUnix ? new Date(renewsUnix * 1000) : new Date(Date.UTC(Number(end.slice(0, 4)), Number(end.slice(5, 7)), 1));
  const renews = isoDay(r);
  const s = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() - 1, r.getUTCDate()));
  const start = isoDay(s) > end ? end : isoDay(s);
  return { start, renews, days: Math.max(1, daysBetween(isoDay(s), renews)) };
}

/** Period-to-date live allowance use against the plan's monthly words, with a straight-line projection. */
function QuotaCard() {
  const { api, workspace } = useDash();
  const end = today();
  // Current allowance period: plan words reset monthly at plan_renews (annual plans too).
  const { start: monthStart, days: daysInMonth, renews } = billingPeriod(workspace?.plan_renews, end);
  const mtd = useQuery(workspace ? `usage:mtd:${monthStart}:${end}` : null, (signal) => api.usageDaily({ start: monthStart, end }, { env: "live", signal }));
  const rows = mtd.data?.data ?? [];
  const cumulative = rows.reduce<number[]>((acc, d) => [...acc, (acc.at(-1) ?? 0) + d.allowance_words], []);
  const used = cumulative.at(-1) ?? 0;
  const projected = rows.length ? Math.round((used / rows.length) * daysInMonth) : 0;
  const quota = workspace?.balance.plan_words_total ?? 0;
  const ov = workspace?.overage;
  return (
    <Card className="mt-4">
      <CardHeader icon={GaugeIcon} title="Words vs plan" desc={<span className="tabular-nums">Live allowance used this period · {dayLabel(monthStart)} to {dayLabel(renews)} · day {rows.length || "–"} of {daysInMonth} · resets {dayLabel(renews)}</span>}
        action={<Legend items={[{ label: "Used", color: "var(--accent)" }, { label: "Projection", color: "var(--mixed)", dashed: true }, { label: "Plan words", color: "var(--ink)", dashed: true }]} />} />
      <div className="grid gap-6 px-5 pb-5 pt-5 sm:px-6 lg:grid-cols-[1fr_240px]">
        {mtd.error ? <ErrorNote error={mtd.error} onRetry={mtd.reload} /> : rows.length && quota ? (
          <QuotaChart values={cumulative} days={daysInMonth} quota={quota} projected={Math.max(projected, used)} labels={rows.map((d) => dayLabel(d.date))} format={fmt.compact} height={230} />
        ) : <Skeleton className="h-[230px] w-full" />}
        <dl className="grid grid-cols-2 gap-3 self-start lg:grid-cols-1">
          {[
            { k: "Plan words", v: fmt.compact(quota), sub: workspace ? PLAN_LABEL[workspace.plan] : "…" },
            { k: "Used this period", v: fmt.compact(used), sub: quota ? fmt.pct(used / quota, 0) + " of plan" : "" },
            { k: "Projected", v: fmt.compact(projected), sub: "at this period’s daily pace", tone: "mixed" },
            { k: "Pay as you go", v: ov?.enabled ? fmt.compact(ov.words_over) : "Off", sub: ov?.enabled ? `${fmt.usd(ov.accrued_usd)} of ${fmt.usd(ov.cap_usd)} cap` : "402 when words run out" },
          ].map((st) => (
            <div key={st.k} className="rounded-2xl bg-bg-subtle/70 p-3.5">
              <dt className="text-[12px] text-muted">{st.k}</dt>
              <dd className={cn("mt-0.5 font-display text-[19px] font-semibold tracking-[-0.02em] tabular-nums", st.tone === "mixed" ? "text-[#9a6200]" : "text-ink")}>{st.v}</dd>
              <dd className="text-[11.5px] text-muted">{st.sub}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  );
}

function LatencyPanel({ rows, rk }: { rows: UsageDay[]; rk: string }) {
  const [ep, setEp] = useState<"rewrite" | "detect">("detect");
  const p50 = rows.map((d) => (ep === "rewrite" ? d.rewrite_p50_ms : d.detect_p50_ms));
  const p95 = rows.map((d) => (ep === "rewrite" ? d.rewrite_p95_ms : d.detect_p95_ms));
  const withData = (xs: number[]) => xs.filter((x) => x > 0);
  return (
    <Card>
      <CardHeader icon={Timer} title="Latency" desc="Server time per request, from the request log. Days without traffic show 0."
        action={<Segmented size="sm" label="Endpoint" value={ep} onChange={setEp} options={[{ value: "detect", label: "/detect" }, { value: "rewrite", label: "/rewrite" }]} />} />
      <div className="px-5 pb-5 pt-4 sm:px-6">
        <div className="mb-4 flex flex-wrap gap-x-8 gap-y-2">
          {[
            { k: "p50 (median day)", v: median(withData(p50)), c: "var(--accent)" },
            { k: "p95 (median day)", v: median(withData(p95)), c: "var(--violet)" },
            { k: "Worst day p95", v: Math.max(0, ...p95), c: "var(--muted)" },
          ].map((st) => (
            <div key={st.k}>
              <p className="inline-flex items-center gap-1.5 text-[12px] text-muted"><span className="size-1.5 rounded-full" style={{ background: st.c }} />{st.k}</p>
              <p className="font-display text-[20px] font-semibold tracking-[-0.02em]"><AnimatedNumber value={st.v} format={fmt.ms} /></p>
            </div>
          ))}
        </div>
        {rows.length ? (
          <AreaChart key={rk + ep} series={p95} labels={rows.map((d) => dayLabel(d.date))} color="var(--violet)" height={150} format={fmt.ms}
            secondary={{ values: p50, color: "var(--accent)", label: "p50" }} />
        ) : <Skeleton className="h-[150px] w-full" />}
        <p className="mt-3 text-[12px] text-muted">{ep === "rewrite" ? "End to end for async rewrites: from the request to the finished job." : "Detect runs synchronously, so this is the full scoring time."}</p>
      </div>
    </Card>
  );
}

function ErrorPanel({ rows, rk }: { rows: UsageDay[]; rk: string }) {
  const requests = sumBy(rows, (d) => d.requests);
  const e4xx = sumBy(rows, (d) => d.errors_4xx), e422 = sumBy(rows, (d) => d.errors_422), e429 = sumBy(rows, (d) => d.errors_429), e5xx = sumBy(rows, (d) => d.errors_5xx);
  const all = e4xx + e422 + e429 + e5xx;
  const items = [
    { k: "422 · Fidelity / platform", v: e422, color: "var(--mixed)", note: "A protected fact changed. Not billed." },
    { k: "429 · Rate limited", v: e429, color: "var(--violet)", note: "Over the per-minute request, word or concurrency limit." },
    { k: "4xx · Client errors", v: e4xx, color: "var(--ai)", note: "Auth, validation, allowance (402) and not-found." },
    { k: "5xx · Server errors", v: e5xx, color: "#8b0000", note: "Includes 503 overloaded when models are busy." },
  ];
  const rate5xx = requests ? e5xx / requests : 0;
  return (
    <Card>
      <CardHeader icon={CircleAlert} title="Error rate" desc="Share of requests that did not return 2xx" />
      <div className="px-5 pb-5 pt-4 sm:px-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="font-display text-[30px] font-semibold leading-none tracking-[-0.03em] tabular-nums"><AnimatedNumber value={requests ? all / requests : 0} format={(v) => fmt.pct(v, 2)} /></p>
            <p className="mt-1 text-[12px] text-muted tabular-nums">{fmt.int(all)} of {fmt.int(requests)} requests</p>
          </div>
          {requests > 0 && (rate5xx < 0.001 ? <Pill tone="human" dot>No server errors</Pill> : <Pill tone="ai" dot>{fmt.pct(rate5xx, 1)} server errors</Pill>)}
        </div>
        {rows.length ? (
          <Bars key={rk} height={84} className="mt-5 gap-[2px]! sm:gap-1!"
            data={rows.map((d) => ({ label: d.date, parts: [{ value: d.errors_5xx, color: "#8b0000" }, { value: d.errors_4xx, color: "var(--ai)" }, { value: d.errors_429, color: "var(--violet)" }, { value: d.errors_422, color: "var(--mixed)" }] }))} />
        ) : <Skeleton className="mt-5 h-[84px] w-full" />}
        <ul className="mt-5 space-y-3">
          {items.map((i) => (
            <li key={i.k} className="flex items-start gap-3">
              <span className="mt-1.5 size-2 shrink-0 rounded-[3px]" style={{ background: i.color }} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-[13px] font-medium text-ink">{i.k}</p>
                  <p className="text-[13px] tabular-nums text-ink-2">{fmt.int(i.v)} <span className="text-muted">· {fmt.pct(requests ? i.v / requests : 0, 2)}</span></p>
                </div>
                <p className="text-[12px] text-muted">{i.note}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

/** Usage alerts: thresholds (share of plan words) stored on the workspace; each fires a usage.threshold webhook once per period. */
function AlertsCard() {
  const { api, toast, workspace, setWorkspace } = useDash();
  return workspace ? <AlertsForm key={workspace.alert_thresholds.join(",")} saved={workspace.alert_thresholds} renews={workspace.plan_renews}
    used={workspace.balance.plan_words_total ? workspace.balance.plan_words_used / workspace.balance.plan_words_total : 0}
    total={workspace.balance.plan_words_total}
    save={async (patch, ok) => {
      try { setWorkspace(await api.updateWorkspace(patch)); toast(ok.title, { desc: ok.desc }); return true; }
      catch (e) { toast("Couldn't save", { desc: toApiError(e).message, tone: "warn" }); return false; }
    }} /> : <Card className="mt-4 p-6" id="alerts"><Skeleton className="h-32 w-full" /></Card>;
}

const ALERT_COLORS = ["var(--accent)", "var(--violet)", "var(--mixed)", "#ff7a45", "var(--ai)"];

function AlertsForm({ saved, used, total, renews, save }: {
  saved: number[]; used: number; total: number; renews: number;
  save: (patch: { alert_thresholds?: number[] }, ok: { title: string; desc?: string }) => Promise<boolean>;
}) {
  const [list, setList] = useState<number[]>(() => [...saved].sort((a, b) => a - b));
  const [saving, setSaving] = useState(false);
  const sorted = [...list].sort((a, b) => a - b);
  const dupes = new Set(sorted).size !== sorted.length;
  const dirty = sorted.join(",") !== [...saved].sort((a, b) => a - b).join(",");
  const pos = (v: number) => `${Math.min(100, v * 100)}%`;
  const run = async (patch: { alert_thresholds?: number[] }, ok: { title: string; desc?: string }) => { setSaving(true); await save(patch, ok); setSaving(false); };

  return (
    <Card className="mt-4 scroll-mt-24" id="alerts">
      <CardHeader icon={BellRing} title="Usage alerts" desc={`Share of plan words used this period. Each threshold sends one usage.threshold webhook per period (next reset ${new Date(renews * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric" })}).`}
        action={<Btn variant="primary" size="sm" disabled={!dirty || dupes || saving} onClick={() => void run({ alert_thresholds: sorted }, { title: "Alerts saved", desc: sorted.length ? sorted.map((p) => `${p}%`).join(" · ") : "No thresholds" })}>{saving && <LoaderCircle className="animate-spin" />}Save alerts</Btn>} />
      <div className="px-5 pb-6 pt-6 sm:px-6">
        <div className="relative h-10">
          <div className="absolute inset-x-0 top-4 h-2 overflow-hidden rounded-full bg-black/[.06]">
            <motion.div className="absolute inset-y-0 left-0 rounded-full bg-accent" initial={{ width: 0 }} animate={{ width: pos(used) }} transition={{ duration: 1, ease: EASE }} />
          </div>
          {sorted.map((p, i) => (
            <motion.div key={`${p}-${i}`} className="absolute top-0 flex -translate-x-1/2 flex-col items-center" animate={{ left: pos(p / 100) }} transition={{ type: "spring", stiffness: 400, damping: 34 }}>
              <span className="text-[10.5px] font-semibold tabular-nums" style={{ color: ALERT_COLORS[i] }}>{p}%</span>
              <span className="mt-0.5 h-4 w-[2px] rounded-full" style={{ background: ALERT_COLORS[i] }} />
            </motion.div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[11px] text-muted tabular-nums">
          <span>0%</span><span>Used {fmt.pct(used, 0)} of plan words</span><span>100%</span>
        </div>

        <div className="mt-6 grid gap-3 md:grid-cols-3 xl:grid-cols-5">
          {list.map((p, i) => (
            <div key={i} className="rounded-2xl bg-white p-4 hairline">
              <div className="flex items-center justify-between">
                <p className="inline-flex items-center gap-2 text-[13px] font-medium text-ink"><span className="size-2 rounded-full" style={{ background: ALERT_COLORS[sorted.indexOf(p)] ?? "var(--muted)" }} />Threshold {i + 1}</p>
                <button type="button" aria-label={`Remove the ${p}% threshold`} onClick={() => setList((xs) => xs.filter((_, j) => j !== i))} className="grid size-6 place-items-center rounded-full text-muted hover:bg-black/[.05] hover:text-ink"><Trash2 className="size-3.5" strokeWidth={1.75} /></button>
              </div>
              <p className="mt-3 font-display text-[24px] font-semibold tracking-[-0.02em] tabular-nums">{p}<span className="text-[15px] text-muted">%</span></p>
              <p className="text-[12px] text-muted tabular-nums">≈ {fmt.compact((total * p) / 100)} words</p>
              <Slider className="mt-3" label={`Threshold ${i + 1}`} min={1} max={100} step={1} value={p} color={ALERT_COLORS[sorted.indexOf(p)] ?? "var(--accent)"}
                onChange={(v) => setList((xs) => xs.map((x, j) => (j === i ? v : x)))} />
            </div>
          ))}
          {list.length < 5 && (
            <button type="button" onClick={() => setList((xs) => [...xs, [50, 90, 60, 70, 75, 95, 25, 40, 10].find((v) => !xs.includes(v)) ?? 1])}
              className="grid min-h-[132px] place-items-center rounded-2xl border border-dashed border-line-strong text-[13px] font-medium text-muted transition-colors hover:border-accent hover:text-accent">
              <span className="inline-flex items-center gap-1.5"><Plus className="size-4" strokeWidth={2} />Add threshold</span>
            </button>
          )}
        </div>
        {dupes && <p className="mt-3 text-[12px] text-[#c2381b]">Two thresholds have the same value.</p>}
        <p className="mt-3 text-[12px] text-muted">Up to 5 thresholds, 1 to 100%. Subscribe a webhook endpoint to <code className="font-mono">usage.threshold</code> in <Link href="/dashboard/settings#webhooks" className="text-accent hover:underline">Settings</Link> to receive them.</p>

        <div className="mt-5 grid gap-3 border-t border-line pt-5 md:grid-cols-2">
          <label className="flex items-center justify-between gap-3 rounded-2xl p-1 opacity-60">
            <span className="flex items-center gap-2.5 text-[13.5px] text-ink-2"><Mail className="size-4 text-muted" strokeWidth={1.75} />Email the owner <Pill>Not available yet</Pill></span>
            <Switch size="sm" label="Email alerts (not available yet)" checked={false} onChange={() => {}} />
          </label>
          <label className="flex items-center justify-between gap-3 rounded-2xl p-1">
            <span className="flex items-center gap-2.5 text-[13.5px] text-ink-2"><CircleAlert className="size-4 text-muted" strokeWidth={1.75} />Hard stop when words run out (unless pay as you go is on, then at its cap)</span>
            <Pill tone="accent">Always on</Pill>
          </label>
        </div>
      </div>
    </Card>
  );
}
