"use client";
/** The workspace's voice profiles (shared with the API), with the web app plan's slots. */
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { ArrowRight, Fingerprint, LoaderCircle, Lock, Plus, Trash2 } from "lucide-react";
import { checkoutId, price, usd } from "@/lib/plans";
import { dataPolicy } from "@/lib/policy";
import { toApiError, type Voice } from "@/lib/client";
import { cn } from "@/lib/cn";
import { useDash, useQuery } from "@/components/dashboard/context";
import { Btn, Card, EASE, Empty, ErrorNote, Modal, PageHeader, Pill, Skeleton, linkBtn } from "@/components/dashboard/ui";
import { Radar } from "@/components/dashboard/viz";
import { AXES, NewVoiceModal, axes } from "@/components/dashboard/VoicesView";
import { useApp } from "./context";
import { useAllowance } from "./allowance";
import { AccountState, fmtInt } from "./parts";
import { PLATFORM_LABEL } from "./results";

const COLORS = ["var(--accent)", "var(--violet)", "var(--human)", "var(--mixed)"];

export function AppVoicesView() {
  const { toast } = useDash();
  const { api, conn, sandbox, refreshAccount } = useApp();
  const a = useAllowance();
  const list = useQuery(conn === "ok" ? "app:voices" : null, (signal) => api.voices({ signal }));
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState<Voice | null>(null);
  const [deleting, setDeleting] = useState(false);
  const voices = list.data?.data ?? [];
  const slots = a?.account.limits.voices ?? 0;
  const unlimited = slots >= 1_000_000;
  const used = sandbox ? voices.length : a?.account.limits.voices_used ?? voices.length;
  const full = !sandbox && !unlimited && used >= slots;
  const next = a?.next ?? null;
  const shownSlots = unlimited ? 0 : Math.min(slots, 12);

  const remove = async () => {
    if (!removing) return;
    setDeleting(true);
    try {
      await api.deleteVoice(removing.id);
      list.setData((d) => d && { ...d, data: d.data.filter((v) => v.id !== removing.id) });
      toast("Voice deleted", { desc: `${removing.name} · 1 slot free`, tone: "info" });
      void refreshAccount();
      setRemoving(null);
    } catch (e) { toast("Couldn't delete the voice", { desc: toApiError(e).message, tone: "warn" }); }
    finally { setDeleting(false); }
  };

  return (
    <>
      <PageHeader title="Voices" desc={<>A voice is learned from 2–50 samples of your own writing, and rewrites use it for rhythm, phrasing and habits. {dataPolicy.voiceProfiles} Facts in your samples are never copied into rewrites.</>}
        actions={<Btn variant="accent" disabled={conn !== "ok" || full || (!sandbox && !a?.hasPlan && slots === 0)} onClick={() => setOpen(true)}><Plus strokeWidth={2} />New voice</Btn>} />

      <AccountState className="mb-4" />

      {a && (
        <Card className="mb-4 p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[13px] font-medium text-muted">Voice slots{a.plan ? <> on {a.plan.name}</> : null}</p>
              <p className="mt-1 font-display text-[26px] font-semibold tracking-[-0.02em] tabular-nums">{used} <span className="text-[15px] font-medium tracking-normal text-muted">{unlimited ? "voices · unlimited" : `of ${slots} used`}</span></p>
              {a.account.api_plan !== "none" && <p className="mt-1 text-[12px] text-muted">Voices are shared with your API plan; the higher limit applies.</p>}
            </div>
            {shownSlots > 0 && (
              <div className="flex flex-wrap gap-1.5" aria-hidden>
                {Array.from({ length: shownSlots }, (_, i) => (
                  <motion.span key={i} className="h-2.5 w-10 rounded-full sm:w-14" initial={{ scaleX: 0 }} animate={{ scaleX: 1, backgroundColor: i < used ? COLORS[i % COLORS.length] : "rgba(0,0,0,.08)" }} transition={{ duration: 0.5, delay: i * 0.06, ease: EASE }} style={{ originX: 0 }} />
                ))}
              </div>
            )}
          </div>
        </Card>
      )}

      {list.error ? <ErrorNote error={list.error} onRetry={list.reload} />
        : conn === "ok" && !list.data ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[340px] rounded-[20px]" />)}</div>
        : conn === "ok" ? (
          <motion.div layout className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <AnimatePresence initial={false}>
              {voices.map((v, i) => (
                <motion.div key={v.id} layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.4, ease: EASE }}>
                  <Card className="flex h-full flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-semibold text-ink">{v.name}</p>
                        <p className="mt-0.5 text-[12px] text-muted">Created {new Date(v.created * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</p>
                      </div>
                      {v.status === "ready" ? <Pill tone="human" dot>Ready</Pill> : v.status === "processing" ? <Pill tone="accent"><LoaderCircle className="size-3 animate-spin" />Building</Pill> : <Pill tone="ai" dot>Failed</Pill>}
                    </div>
                    <div className="mx-auto mt-3 w-full max-w-[200px]">
                      {v.traits ? <Radar values={axes(v.traits)} labels={AXES} size={200} color={COLORS[i % COLORS.length]} showLabels />
                        : <div className="grid aspect-square place-items-center rounded-full bg-bg-subtle/60 text-center text-[12px] text-muted">{v.status === "processing" ? "Measuring your samples…" : "No profile"}</div>}
                    </div>
                    <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl bg-bg-subtle/70 p-2"><dt className="text-[11px] text-muted">Samples</dt><dd className="text-[14px] font-semibold tabular-nums">{v.samples}</dd></div>
                      <div className="rounded-xl bg-bg-subtle/70 p-2"><dt className="text-[11px] text-muted">Words</dt><dd className="text-[14px] font-semibold tabular-nums">{fmtInt(v.words)}</dd></div>
                      <div className="rounded-xl bg-bg-subtle/70 p-2" title="How AI-like the detectors find your own samples"><dt className="text-[11px] text-muted">Baseline</dt><dd className="text-[14px] font-semibold tabular-nums">{v.baseline ? `${Math.round(v.baseline.ai_likelihood_mean * 100)}%` : "—"}</dd></div>
                    </dl>
                    {v.status === "failed" && <p className="mt-3 text-[12px] text-[#8f2a12]">Couldn&apos;t build this profile{v.error ? `: ${v.error}` : "."} Delete it and try again.</p>}
                    {v.style_card?.summary && <p className="mt-3 line-clamp-3 text-[12.5px] leading-relaxed text-ink-2">{v.style_card.summary}</p>}
                    {!!v.platforms.length && <div className="mt-3 flex flex-wrap gap-1">{v.platforms.map((p) => <Pill key={p}>{PLATFORM_LABEL[p] ?? p}</Pill>)}</div>}
                    <div className="mt-auto flex gap-2 pt-4">
                      <Link href="/app" className={linkBtn("secondary", "sm")}>Use in the editor</Link>
                      <Btn size="sm" variant="dangerGhost" onClick={() => setRemoving(v)}><Trash2 strokeWidth={1.75} />Delete</Btn>
                    </div>
                  </Card>
                </motion.div>
              ))}
            </AnimatePresence>
            {full && next ? (
              <motion.div layout className="relative flex min-h-[300px] flex-col justify-between overflow-hidden rounded-[20px] bg-night p-6 text-night-ink shadow-[var(--shadow-card)]">
                <div className="relative">
                  <span className="grid size-10 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15"><Lock className="size-4 text-[#9DB0FF]" strokeWidth={1.75} /></span>
                  <p className="mt-4 text-[16px] font-semibold">All {slots} voice slot{slots === 1 ? "" : "s"} used</p>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-night-muted">Writing for clients or several channels? {next.name} gives you {next.kpis.find((k) => k.label === "Voices")?.value ?? "more"} voices and {next.words === null ? "unlimited words (fair use)" : `${fmtInt(next.words)} words a month`}.</p>
                </div>
                <div className="relative mt-5">
                  <p className="mb-3 text-[12.5px] text-night-muted tabular-nums">{usd(price(next, "annual"))}/mo billed yearly <s className="ml-1 opacity-70">{usd(next.monthly)}</s></p>
                  <Link href={`/app/billing?plan=${checkoutId(next)}&billing=${a?.billing ?? "annual"}#plans`} className={cn(linkBtn("secondary"), "w-full bg-white text-ink hover:bg-white/90")}>Upgrade to {next.name}<ArrowRight strokeWidth={1.75} /></Link>
                </div>
              </motion.div>
            ) : !full && (
              <motion.button layout type="button" onClick={() => setOpen(true)} disabled={!sandbox && slots === 0}
                className="group grid min-h-[300px] place-items-center rounded-[20px] border border-dashed border-line-strong bg-white/40 p-6 text-center transition-colors hover:border-accent hover:bg-accent-soft/30 focus-visible:outline-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-60">
                <div>
                  <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-white text-muted shadow-[var(--shadow-card)] transition-all group-hover:-translate-y-0.5 group-hover:text-accent"><Fingerprint className="size-5" strokeWidth={1.75} /></span>
                  <p className="mt-3 text-[14px] font-medium text-ink">{slots === 0 && !sandbox ? "Voices need a plan" : "Create a voice"}</p>
                  <p className="mt-1 text-[12.5px] text-muted">{slots === 0 && !sandbox ? "Every web app plan includes at least one." : unlimited || sandbox ? "Drop in a few posts or emails" : `${slots - used} slot${slots - used === 1 ? "" : "s"} free · drop in a few posts or emails`}</p>
                </div>
              </motion.button>
            )}
          </motion.div>
        ) : conn === "loading" ? null : <Card><Empty icon={Fingerprint} title="No voices to show yet" desc="Your voice profiles appear here once the service is live." /></Card>}

      <NewVoiceModal open={open} onClose={() => setOpen(false)} title="New voice" createVoice={(body) => api.createVoice(body)}
        note={sandbox ? "Sandbox: traits are measured for real; the style card is assembled without a model." : "Takes about a minute. Samples are deleted once the profile is built."}
        onCreated={(v) => { list.setData((d) => ({ object: "list", data: [v, ...(d?.data ?? [])] })); toast("Building voice", { desc: `${v.name} · ${v.samples} samples, ${fmtInt(v.words)} words`, tone: "info" }); void refreshAccount(); setTimeout(list.reload, 15_000); }} />

      <Modal open={!!removing} onClose={() => setRemoving(null)} size="sm" title={`Delete “${removing?.name ?? ""}”?`}
        desc="This deletes the voice's style measurements and frees a slot. It can't be restored. Rewrites you already copied out aren't affected."
        footer={<>
          <Btn onClick={() => setRemoving(null)}>Cancel</Btn>
          <Btn variant="danger" disabled={deleting} onClick={() => void remove()}>{deleting && <LoaderCircle className="animate-spin" />}Delete voice</Btn>
        </>} />
    </>
  );
}
