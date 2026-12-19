"use client";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { ChevronRight, Filter, LoaderCircle, Play, Radio, RotateCcw, ScrollText, Search, X } from "lucide-react";
import { API_BASE, toApiError, type ApiClientError, type Env, type RequestLog } from "@/lib/client";
import { cn } from "@/lib/cn";
import { dataPolicy } from "@/lib/policy";
import { CodeBlock } from "./CodeBlock";
import { useDash, useQuery } from "./context";
import { ENDPOINT_PATHS, dateTimeLabel, fmt } from "./data";
import { Btn, Card, CopyButton, Drawer, EASE, Empty, ErrorNote, MethodPill, PageHeader, Pill, Segmented, SkeletonRows, StatusPill, Switch, TableWrap, inputBase, linkBtn, td, th, trCls } from "./ui";

type StatusFilter = "all" | "ok" | "error";
type Row = RequestLog & { fresh?: boolean };
const PAGE = 50;
const ENDPOINTS = ["rewrite", "detect", "voices", "jobs", "usage"];

export function LogsView({ initialId }: { initialId?: string }) {
  const { api, env } = useDash();
  const [status, setStatus] = useState<StatusFilter>("all");
  const [endpoint, setEndpoint] = useState("all");
  const [key, setKey] = useState("all");
  const [q, setQ] = useState("");
  const [live, setLive] = useState(false);
  const [openId, setOpenId] = useState<string | null>(initialId ?? null);
  const [drawerOpen, setDrawerOpen] = useState(!!initialId);
  const openRow = (id: string) => { setOpenId(id); setDrawerOpen(true); };
  const keys = useQuery("logs:keys", (signal) => api.keys({ signal }));
  const filters = { status: status === "all" ? undefined : status, endpoint: endpoint === "all" ? undefined : endpoint, key_id: key === "all" ? undefined : key, env } as const;
  const fkey = `logs:${env}:${status}:${endpoint}:${key}`;
  const first = useQuery(fkey, (signal) => api.requests({ limit: PAGE, ...filters }, { signal }));
  // Older pages and live-tail rows are kept per filter set.
  const [more, setMore] = useState<{ key: string; rows: Row[]; hasMore: boolean | null }>({ key: fkey, rows: [], hasMore: null });
  const [fresh, setFresh] = useState<{ key: string; rows: Row[] }>({ key: fkey, rows: [] });
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<ApiClientError | null>(null);
  const older = more.key === fkey ? more.rows : [];
  const newer = fresh.key === fkey ? fresh.rows : [];
  const firstRows = first.data?.data ?? [];
  const seen = new Set<string>();
  const rows: Row[] = [...newer, ...firstRows, ...older].filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
  const hasMore = more.key === fkey && more.hasMore !== null ? more.hasMore : !!first.data?.has_more;

  const loadMore = async () => {
    const last = rows.at(-1);
    if (!last || loadingMore) return;
    setLoadingMore(true); setMoreError(null);
    try {
      const page = await api.requests({ limit: PAGE, before: last.id, ...filters });
      setMore({ key: fkey, rows: [...older, ...page.data], hasMore: !!page.has_more });
    } catch (e) { setMoreError(toApiError(e)); } finally { setLoadingMore(false); }
  };

  // Live tail: poll the first page and prepend anything new.
  const fnRef = useLatest(async () => {
    const page = await api.requests({ limit: 20, ...filters });
    const known = new Set(rows.map((r) => r.id));
    const byId = new Map(page.data.map((r) => [r.id, r]));
    const add = page.data.filter((r) => !known.has(r.id)).map((r) => ({ ...r, fresh: true }));
    // Rows already shown pick up their async job's outcome (job_status, job_duration_ms, error_code).
    first.setData((d) => d && { ...d, data: d.data.map((x) => byId.get(x.id) ?? x) });
    setFresh({ key: fkey, rows: [...add, ...newer.map((r) => ({ ...(byId.get(r.id) ?? r), fresh: false }))].slice(0, 200) });
  });
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => { void fnRef.current().catch(() => {}); }, 4000);
    return () => clearInterval(t);
  }, [live, fnRef]);

  const filtered = q ? rows.filter((r) => `${r.id} ${r.job_id ?? ""} ${r.path} ${r.status} ${r.error_code ?? ""}`.toLowerCase().includes(q.toLowerCase())) : rows;
  const active = rows.find((r) => r.id === openId) ?? null;
  const hasFilters = status !== "all" || endpoint !== "all" || key !== "all" || q;
  const reset = () => { setStatus("all"); setEndpoint("all"); setKey("all"); setQ(""); };
  const keyName = (id: string | null) => (id ? keys.data?.data.find((k) => k.id === id)?.prefix ?? id : "Dashboard");

  return (
    <>
      <PageHeader title="Logs" desc={`Every ${env} request in this workspace: metadata only. Request and response bodies are never stored.`}
        actions={<label className="inline-flex h-9 items-center gap-2.5 rounded-full bg-white pl-3.5 pr-1.5 text-[13.5px] font-medium text-ink-2 hairline">
          <Radio className={cn("size-4", live ? "text-human" : "text-muted")} strokeWidth={1.75} />Live tail
          <Switch size="sm" tone="human" label="Live tail" checked={live} onChange={setLive} />
        </label>} />

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:p-5 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1 lg:max-w-[320px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" strokeWidth={1.75} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search request ID, job ID, status…" aria-label="Search loaded logs" className={cn(inputBase, "h-9 w-full bg-white pl-9 pr-3 text-[13.5px]")} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented size="sm" label="Status" value={status} onChange={setStatus} options={[{ value: "all", label: "All" }, { value: "ok", label: "Success" }, { value: "error", label: "Errors" }]} />
            <FilterSelect label="Endpoint" value={endpoint} onChange={setEndpoint} options={ENDPOINTS.map((e) => ({ value: e, label: ENDPOINT_PATHS[e]?.path ?? e }))} />
            <FilterSelect label="Key" value={key} onChange={setKey} options={(keys.data?.data ?? []).filter((k) => k.env === env).map((k) => ({ value: k.id, label: `${k.name} · ${k.prefix}` }))} />
            <AnimatePresence>
              {hasFilters && (
                <motion.button type="button" onClick={reset} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
                  className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[12.5px] font-medium text-muted hover:bg-black/[.05] hover:text-ink">
                  <X className="size-3.5" />Clear
                </motion.button>
              )}
            </AnimatePresence>
          </div>
          <p className="text-[12.5px] text-muted tabular-nums lg:ml-auto">{first.loading && !first.data ? "Loading…" : `${filtered.length} ${filtered.length === 1 ? "request" : "requests"} loaded`}</p>
        </div>

        {first.error ? <ErrorNote error={first.error} onRetry={first.reload} className="m-5" /> : first.data && filtered.length === 0 ? (
          hasFilters
            ? <Empty icon={ScrollText} title="No requests match" desc="Try a different status, endpoint or key." action={<Btn size="sm" onClick={reset}><RotateCcw strokeWidth={1.75} />Reset filters</Btn>} />
            : <Empty icon={ScrollText} title={`No ${env} requests yet`} desc={env === "test" ? "Run a rewrite in the Playground or call the API with a test key." : "Calls made with a live key show up here."} action={<Link href="/dashboard/playground" className={linkBtn("primary", "sm")}>Open Playground</Link>} />
        ) : (
          <TableWrap>
            <thead>
              <tr><th className={th}>Request</th><th className={th}>Endpoint</th><th className={th}>Status</th><th className={th}>Key</th><th className={cn(th, "text-right")}>Words billed</th><th className={cn(th, "text-right")}>Latency</th><th className={th}>Job</th><th className={th}><span className="sr-only">Open</span></th></tr>
            </thead>
            <tbody>
              {!first.data && <SkeletonRows rows={6} cols={8} />}
              <AnimatePresence initial={false}>
                {filtered.map((r) => (
                  <motion.tr key={r.id} layout="position" onClick={() => openRow(r.id)}
                    initial={r.fresh ? { opacity: 0, backgroundColor: "rgba(10,108,255,.10)" } : { opacity: 0 }}
                    animate={{ opacity: 1, backgroundColor: "rgba(10,108,255,0)" }} exit={{ opacity: 0 }} transition={{ duration: r.fresh ? 1.6 : 0.25, ease: EASE }}
                    className={cn(trCls, "cursor-pointer", drawerOpen && openId === r.id && "!bg-accent-soft/60")}>
                    <td className={td}>
                      <button type="button" onClick={(e) => { e.stopPropagation(); openRow(r.id); }} className="rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" aria-label={`Open request ${r.id}`}>
                        <span className="block font-mono text-[12.5px] text-ink">{r.id}</span>
                        <span className="block font-mono text-[11.5px] text-muted">{dateTimeLabel(r.created)}</span>
                      </button>
                    </td>
                    <td className={td}><span className="inline-flex items-center gap-2"><MethodPill method={r.method} /><span className="font-mono text-[12.5px] text-ink">{r.path}</span></span></td>
                    <td className={td}><StatusPill status={r.status} />{r.error_code && <span className="ml-1.5 font-mono text-[11px] text-muted">{r.error_code}</span>}</td>
                    <td className={cn(td, "font-mono text-[12px]")}>{keyName(r.key_id)}</td>
                    <td className={cn(td, "text-right")}>{r.words_billed ? fmt.int(r.words_billed) : "—"}</td>
                    <td className={cn(td, "text-right")}>
                      <span className={cn((r.job_duration_ms ?? r.duration_ms) > 60_000 && "text-[#9a6200]")}>{fmt.ms(r.job_duration_ms ?? r.duration_ms)}</span>
                      {r.job_duration_ms != null && <span className="block text-[11px] text-muted">end to end</span>}
                    </td>
                    <td className={td}>{r.job_id ? <span className="inline-flex flex-col gap-0.5"><JobStatusPill status={r.job_status} /><span className="font-mono text-[11px] text-muted">{r.job_id}</span></span> : <span className="text-muted">—</span>}</td>
                    <td className={cn(td, "w-8")}><ChevronRight className="size-4 text-muted" strokeWidth={1.75} /></td>
                  </motion.tr>
                ))}
              </AnimatePresence>
            </tbody>
          </TableWrap>
        )}
        {(hasMore || moreError) && !q && (
          <div className="flex flex-col items-center gap-3 border-t border-line p-4">
            {moreError && <ErrorNote error={moreError} className="w-full" />}
            <Btn size="sm" onClick={() => void loadMore()} disabled={loadingMore}>{loadingMore && <LoaderCircle className="animate-spin" />}Load older requests</Btn>
          </div>
        )}
      </Card>

      <Drawer open={drawerOpen && !!openId} onClose={() => setDrawerOpen(false)}
        title={active ? <span className="inline-flex items-center gap-2"><MethodPill method={active.method} /><span className="font-mono">{active.path}</span></span> : <span className="font-mono">{openId}</span>}
        subtitle={openId && <span className="inline-flex items-center gap-1 font-mono">{openId}<CopyButton value={openId} label="Copy request ID" size="xs" /></span>}
        footer={<div className="flex flex-wrap gap-2">
          <Link href="/dashboard/playground" className={linkBtn("primary", "sm")}><Play strokeWidth={1.75} />Open Playground</Link>
          <Link href={active?.endpoint === "detect" ? "/docs/api/detect" : "/docs/api/rewrite"} className={linkBtn("secondary", "sm")}>API reference</Link>
        </div>}>
        {openId && <LogDetail key={openId} id={openId} keyName={keyName} />}
      </Drawer>
    </>
  );
}

function useLatest<T>(v: T) {
  const ref = useRef(v);
  useEffect(() => { ref.current = v; });
  return ref;
}

export function JobStatusPill({ status }: { status?: RequestLog["job_status"] }) {
  if (!status) return <span className="text-muted">—</span>;
  const tone = status === "succeeded" ? "human" : status === "failed" ? "ai" : "accent";
  return <Pill tone={tone} dot>{status === "queued" || status === "running" ? <><LoaderCircle className="size-3 animate-spin" />{status}</> : status}</Pill>;
}

function FilterSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <label className={cn("relative inline-flex h-8 items-center gap-1.5 rounded-full pl-3 pr-2 text-[12.5px] font-medium hairline transition-colors", value !== "all" ? "bg-accent-soft text-accent-ink" : "bg-white text-ink-2")}>
      <Filter className="size-3.5 opacity-70" strokeWidth={1.75} />
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="max-w-[200px] cursor-pointer appearance-none truncate bg-transparent pr-4 outline-none">
        <option value="all">{label}: all</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronRight className="pointer-events-none absolute right-2 size-3 rotate-90 opacity-60" />
    </label>
  );
}

function LogDetail({ id, keyName }: { id: string; keyName: (id: string | null) => string }) {
  const { api } = useDash();
  const req = useQuery(`log:${id}`, (signal) => api.request(id, { signal }));
  const r = req.data;
  const job = useQuery(r?.job_id ? `log-job:${r.job_id}:${r.env}` : null, (signal) => api.job(r!.job_id!, { env: r!.env as Env, signal }));
  const [tab, setTab] = useState<"job" | "curl">("curl");

  if (req.error) return <div className="p-5 sm:p-6"><ErrorNote error={req.error} onRetry={req.reload} /></div>;
  if (!r) return <div className="grid place-items-center p-16"><LoaderCircle className="size-5 animate-spin text-muted" /></div>;

  const jobError = job.data?.error;
  const curl = `curl -X ${r.method} ${API_BASE}${r.path.startsWith("/dashboard/") ? r.path.replace("/dashboard/v1", "/v1") : r.path} \\\n  -H "Authorization: Bearer $API_KEY" \\\n  -H "Content-Type: application/json"${r.method === "POST" ? ` \\\n  -d @request.json` : ""}`;
  const code = tab === "job" && r.job_id ? (job.data ? JSON.stringify(job.data, null, 2) : job.error ? `// ${job.error.code}: ${job.error.message}` : "// Loading job…") : curl;
  const meta = [
    ["Status", <span key="s" className="inline-flex items-center gap-1.5"><StatusPill status={r.status} />{r.error_code && <span className="font-mono text-[11.5px] text-muted">{r.error_code}</span>}</span>],
    ["Time", dateTimeLabel(r.created)],
    ["Mode", <Pill key="e" tone={r.env === "live" ? "human" : "mixed"} className="uppercase">{r.env}</Pill>],
    ["Caller", <span key="k" className="font-mono">{keyName(r.key_id)}</span>],
    ["Response time", fmt.ms(r.duration_ms)],
    ["Job status", r.job_id ? <JobStatusPill key="js" status={r.job_status ?? job.data?.status} /> : "—"],
    ["Job duration", r.job_duration_ms != null ? `${fmt.ms(r.job_duration_ms)} end to end` : r.job_id ? "Not finished" : "—"],
    ["Words billed", r.words_billed ? fmt.int(r.words_billed) : r.env === "test" ? "0 · test mode" : "0"],
    ["Job", r.job_id ? <span key="j" className="inline-flex items-center gap-1 font-mono text-[12.5px]">{r.job_id}<CopyButton value={r.job_id} label="Copy job ID" size="xs" /></span> : "—"],
  ] as const;

  return (
    <div className="space-y-6 p-5 sm:p-6">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5">
        {meta.map(([k, v], i) => (
          <motion.div key={k} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 + i * 0.03, duration: 0.35 }}>
            <dt className="text-[11.5px] uppercase tracking-[0.06em] text-muted">{k}</dt>
            <dd className="mt-1 text-[13.5px] text-ink tabular-nums">{v}</dd>
          </motion.div>
        ))}
      </dl>

      {r.job_id && (
        <section className="rounded-2xl bg-bg-subtle/70 p-3.5 text-[13px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium text-ink">Job {job.data ? <Pill tone={job.data.status === "succeeded" ? "human" : job.data.status === "failed" ? "ai" : "accent"} dot>{job.data.status}</Pill> : <LoaderCircle className="inline size-3.5 animate-spin text-muted" />}</p>
            <button type="button" onClick={() => setTab("job")} className="text-[12.5px] font-medium text-accent hover:text-accent-ink">View job JSON</button>
          </div>
          {jobError && <p className="mt-1.5 text-[12.5px] text-[#8f2a12]"><span className="font-mono">{jobError.code}</span> · {jobError.message}</p>}
          {job.error && <p className="mt-1.5 text-[12.5px] text-muted">{job.error.message}</p>}
        </section>
      )}


      <section>
        {r.job_id && <Segmented size="sm" label="View" value={tab} onChange={setTab} className="mb-3"
          options={[{ value: "curl" as const, label: "cURL" }, { value: "job" as const, label: "Job" }]} />}
        <CodeBlock code={code} title={tab === "job" && r.job_id ? `GET /v1/jobs/${r.job_id} (metadata)` : "Reproduce with an API key"} maxH="max-h-[360px]" />
        <p className="mt-2 text-[11.5px] text-muted">{dataPolicy.logs} Results go to the caller, not the dashboard.</p>
      </section>
    </div>
  );
}
