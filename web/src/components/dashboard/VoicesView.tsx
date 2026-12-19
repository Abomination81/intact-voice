"use client";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { AudioLines, CircleAlert, ClipboardPaste, CloudUpload, FileText, Fingerprint, LoaderCircle, Plus, ScanSearch, SquareTerminal, Trash2, X } from "lucide-react";
import { LIMITS, PLATFORMS, countWords, type VoiceTraits } from "contract";
import { toApiError, type ApiClientError, type Voice } from "@/lib/client";
import { cn } from "@/lib/cn";
import { useDash, useQuery } from "./context";
import { ago, fmt } from "./data";
import { Btn, Card, CopyButton, Drawer, EASE, Empty, ErrorNote, Field, Modal, PageHeader, Pill, Skeleton, inputCls, linkBtn } from "./ui";
import { Radar } from "./viz";

const PLATFORM_LABEL: Record<string, string> = { x: "X", blog: "Blog", thread: "Thread", email: "Email", linkedin: "LinkedIn", generic: "Generic" };
const COLORS = ["var(--accent)", "var(--violet)", "var(--human)", "var(--mixed)"];
export const AXES = ["Sentence spread", "Contractions", "Questions", "First person", "Reading grade", "Long paragraphs"] as const;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Six measured habits scaled to 0..1 for the radar (scales chosen so typical writing lands mid-range). */
export function axes(t: VoiceTraits) {
  return [
    clamp01(t.sentence_length_sd / Math.max(1, t.sentence_length_mean)),
    clamp01(t.contractions_per_100_words / 4),
    clamp01(t.punctuation_per_100_words.question / 1.5),
    clamp01(t.first_person_per_100_words / 6),
    clamp01(t.reading_grade / 16),
    clamp01(t.paragraph_sentences_mean / 8),
  ];
}

export function VoicesView({ openNew = false }: { openNew?: boolean }) {
  const { api, env, toast } = useDash();
  const list = useQuery(`voices:${env}`, (signal) => api.voices({ signal }));
  const [open, setOpen] = useState(openNew);
  const [detail, setDetail] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [deleting, setDeleting] = useState<Voice | null>(null);
  const [busy, setBusy] = useState(false);
  const voices = list.data?.data ?? [];
  const processing = voices.filter((v) => v.status === "processing").map((v) => v.id).join(",");

  // Poll voices that are still being built until they are ready (or failed).
  const apiRef = useRef(api);
  useEffect(() => { apiRef.current = api; });
  const setData = list.setData;
  useEffect(() => {
    if (!processing) return;
    const ids = processing.split(",");
    const t = setInterval(async () => {
      for (const id of ids) {
        try {
          const v = await apiRef.current.voice(id);
          if (v.status === "processing") continue;
          setData((d) => d && { ...d, data: d.data.map((x) => (x.id === id ? v : x)) });
          if (v.status === "ready") toast("Voice ready", { desc: `${v.name} can now be used as voice_id` });
          else toast("Voice failed", { desc: `${v.name}: ${v.error ?? "could not be built."}`, tone: "warn" });
        } catch { /* keep polling */ }
      }
    }, 1500);
    return () => clearInterval(t);
  }, [processing, setData, toast]);

  const remove = async () => {
    const v = deleting!;
    setBusy(true);
    try {
      await api.deleteVoice(v.id);
      list.setData((d) => d && { ...d, data: d.data.filter((x) => x.id !== v.id) });
      if (detail === v.id) setDrawerOpen(false);
      setDeleting(null);
      toast("Voice deleted", { desc: `${v.name} · samples removed`, tone: "warn" });
    } catch (e) { toast("Couldn't delete the voice", { desc: toApiError(e).message, tone: "warn" }); } finally { setBusy(false); }
  };

  const active = voices.find((v) => v.id === detail) ?? null;

  return (
    <>
      <PageHeader title="Voices" desc={`A voice is measured from 2 to 50 samples by one writer. Rewrite uses it for style; Detect can score against its baseline. Showing ${env} voices.`}
        actions={<Btn variant="accent" onClick={() => setOpen(true)}><Plus strokeWidth={2} />New voice</Btn>} />

      {list.error && <ErrorNote error={list.error} onRetry={list.reload} className="mb-4" />}

      <motion.div layout className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {!list.data && !list.error && [0, 1].map((i) => <Card key={i} className="p-5"><Skeleton className="h-5 w-40" /><Skeleton className="mt-4 h-[150px] w-full" /><Skeleton className="mt-4 h-12 w-full" /></Card>)}
        <AnimatePresence initial={false}>
          {voices.map((v, i) => (
            <motion.div key={v.id} layout initial={{ opacity: 0, scale: 0.96, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.45, ease: EASE }}>
              <VoiceCard v={v} color={COLORS[i % COLORS.length]} onOpen={() => { setDetail(v.id); setDrawerOpen(true); }} onDelete={() => setDeleting(v)} />
            </motion.div>
          ))}
        </AnimatePresence>
        {list.data && (
          <motion.button layout type="button" onClick={() => setOpen(true)}
            className="group grid min-h-[280px] place-items-center rounded-[20px] border border-dashed border-line-strong bg-white/40 p-6 text-center transition-colors hover:border-accent hover:bg-accent-soft/30 focus-visible:outline-2 focus-visible:outline-accent">
            <div>
              <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-white text-muted shadow-[var(--shadow-card)] transition-all group-hover:-translate-y-0.5 group-hover:text-accent"><Plus className="size-5" strokeWidth={1.75} /></span>
              <p className="mt-3 text-[14px] font-medium text-ink">{voices.length ? "Create a voice" : `No ${env} voices yet`}</p>
              <p className="mt-1 text-[12.5px] text-muted">Paste or upload a few posts, emails or newsletters</p>
            </div>
          </motion.button>
        )}
      </motion.div>

      <NewVoiceModal open={open} onClose={() => setOpen(false)}
        onCreated={(v) => { list.setData((d) => ({ object: "list", data: [v, ...(d?.data ?? [])] })); toast("Building voice", { desc: `${v.name} · ${v.samples} samples, ${fmt.int(v.words)} words`, tone: "info" }); }} />

      <Drawer open={drawerOpen && !!active} onClose={() => setDrawerOpen(false)} width="max-w-[640px]"
        title={active && <span className="inline-flex items-center gap-2"><Fingerprint className="size-4 text-violet" strokeWidth={1.75} />{active.name}</span>}
        subtitle={active && <span className="inline-flex items-center gap-1 font-mono">{active.id}<CopyButton value={active.id} label="Copy voice ID" size="xs" /></span>}
        footer={active && <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/playground" className={linkBtn("primary", "sm")}><SquareTerminal strokeWidth={1.75} />Try in Playground</Link>
          <Btn size="sm" variant="dangerGhost" className="ml-auto" onClick={() => setDeleting(active)}><Trash2 strokeWidth={1.75} />Delete</Btn>
        </div>}>
        {active && <VoiceDetail v={active} />}
      </Drawer>

      <Modal open={!!deleting} onClose={() => setDeleting(null)} size="sm" title="Delete this voice?"
        icon={<span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-ai/10 text-[#c2381b]"><Trash2 className="size-5" strokeWidth={1.75} /></span>}
        desc={deleting && <>Rewrites and calibrated detections using <code className="font-mono text-ink-2">{deleting.id}</code> will fail with 404. Samples were never stored after the build; deleting clears the profile, including its example sentences.</>}
        footer={<><Btn onClick={() => setDeleting(null)}>Cancel</Btn><Btn variant="danger" disabled={busy} onClick={() => void remove()}>{busy && <LoaderCircle className="animate-spin" />}Delete voice</Btn></>} />
    </>
  );
}

function StatusBadge({ status }: { status: Voice["status"] }) {
  return status === "processing" ? <Pill tone="accent"><LoaderCircle className="size-3 animate-spin" />Building</Pill>
    : status === "failed" ? <Pill tone="ai"><CircleAlert className="size-3" />Failed</Pill> : <Pill tone="human" dot>Ready</Pill>;
}

function VoiceCard({ v, color, onOpen, onDelete }: { v: Voice; color: string; onOpen: () => void; onDelete: () => void }) {
  const t = v.traits;
  const vals = t ? axes(t) : AXES.map(() => 0.3);
  const top = AXES.map((a, i) => ({ t: a, v: vals[i] })).sort((a, b) => b.v - a.v).slice(0, 3);
  const pending = v.status !== "ready";
  return (
    <Card className="group relative flex h-full flex-col overflow-hidden transition-shadow duration-300 hover:shadow-[var(--shadow-float)]">
      <div className="flex items-start justify-between gap-3 px-5 pt-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[15.5px] font-semibold tracking-[-0.01em] text-ink">{v.name}</h3>
            <StatusBadge status={v.status} />
          </div>
          <div className="mt-0.5 flex items-center gap-0.5">
            <code className="font-mono text-[12px] text-muted">{v.id}</code>
            <CopyButton value={v.id} label={`Copy ${v.id}`} size="xs" />
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-1">{v.platforms.map((p) => <span key={p} className="rounded-full bg-bg-subtle px-2 py-0.5 text-[11px] font-medium text-ink-2 hairline">{PLATFORM_LABEL[p] ?? p}</span>)}</div>
      </div>

      <button type="button" onClick={onOpen} disabled={!t && v.status !== "failed"} aria-label={`Open the fingerprint for ${v.name}`}
        className={cn("relative flex items-center gap-4 px-5 pt-2 text-left transition-opacity focus-visible:outline-2 focus-visible:outline-accent", pending && "opacity-40")}>
        <div className="w-[150px] shrink-0"><Radar values={vals} size={150} color={color} /></div>
        <ul className="min-w-0 flex-1 space-y-2">
          <li className="text-[11px] font-medium uppercase tracking-[0.07em] text-muted">Strongest habits</li>
          {top.map((x) => (
            <li key={x.t}>
              <div className="flex items-baseline justify-between text-[12.5px]"><span className="truncate text-ink-2">{x.t}</span><span className="tabular-nums text-muted">{Math.round(x.v * 100)}</span></div>
              <div className="mt-1 h-1 overflow-hidden rounded-full bg-black/[.06]"><motion.div className="h-full rounded-full" style={{ background: color }} initial={{ width: 0 }} whileInView={{ width: `${x.v * 100}%` }} viewport={{ once: true }} transition={{ duration: 0.9, ease: EASE }} /></div>
            </li>
          ))}
        </ul>
        {v.status === "processing" && <div className="absolute inset-0 animate-pulse bg-white/40" />}
      </button>

      <dl className="mx-5 mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-bg-subtle/70 p-3 text-center">
        <div><dt className="text-[11px] text-muted">Samples</dt><dd className="text-[14px] font-semibold tabular-nums text-ink">{v.samples}</dd></div>
        <div><dt className="text-[11px] text-muted">Words</dt><dd className="text-[14px] font-semibold tabular-nums text-ink">{fmt.compact(v.words)}</dd></div>
        <div>
          <dt className="text-[11px] text-muted" title="How the Detect API scores this writer's own samples">Baseline</dt>
          <dd className="text-[14px] font-semibold tabular-nums text-human">{v.baseline ? `${Math.round(v.baseline.ai_likelihood_mean * 100)}%` : "—"}</dd>
        </div>
      </dl>
      <p className="mx-5 mt-2 text-[11.5px] leading-snug text-muted">
        {v.status === "failed" ? <span className="text-[#8f2a12]">Couldn’t build this profile{v.error ? `: ${v.error}` : "."} Delete it and try again.</span> : <>Baseline = Detect’s AI-likelihood on this writer’s own samples. Use <code className="font-mono">calibrate_to</code> to score relative to it.</>}
      </p>

      <div className="mt-auto flex items-center gap-1 border-t border-line px-3 py-2.5 pt-2.5">
        <Btn size="sm" variant="ghost" onClick={onOpen} disabled={!t}><Fingerprint strokeWidth={1.75} />Fingerprint</Btn>
        <Link href="/docs/api/detect" className={linkBtn("ghost", "sm")}><ScanSearch strokeWidth={1.75} />Calibrate</Link>
        <Btn size="sm" variant="dangerGhost" className="ml-auto" onClick={onDelete} aria-label={`Delete ${v.name}`}><Trash2 strokeWidth={1.75} /></Btn>
      </div>
      <p className="sr-only">Created {ago(v.created)}</p>
    </Card>
  );
}

const PUNCT: { k: keyof VoiceTraits["punctuation_per_100_words"]; label: string }[] = [
  { k: "period", label: "Period" }, { k: "comma", label: "Comma" }, { k: "colon", label: "Colon" }, { k: "question", label: "Question" },
  { k: "exclamation", label: "Exclaim" }, { k: "em_dash", label: "Em dash" }, { k: "semicolon", label: "Semicolon" }, { k: "parenthesis", label: "Paren" }, { k: "ellipsis", label: "Ellipsis" },
];
const human = (s: string) => s.replace(/_/g, " ");

/** The measured fingerprint, in the style of the home page's VoiceFingerprint card. */
function VoiceDetail({ v }: { v: Voice }) {
  const t = v.traits;
  if (!t) return <div className="p-6"><Empty icon={AudioLines} title="No traits yet" desc={v.status === "failed" ? `This voice failed to build${v.error ? `: ${v.error}` : "."}` : "The profile is still being measured."} /></div>;
  const histMax = Math.max(0.01, ...t.sentence_length_hist.map((h) => h.share));
  const punctMax = Math.max(0.1, ...PUNCT.map((p) => t.punctuation_per_100_words[p.k]));
  const detectors = Object.entries(v.baseline?.detectors ?? {});
  return (
    <div className="space-y-6 p-5 sm:p-6">
      <div className="grid gap-5 sm:grid-cols-2">
        <section>
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Sentence length</p>
          <div className="mt-3 flex h-[84px] items-end gap-[5px]">
            {t.sentence_length_hist.map((h, i) => (
              <div key={h.bucket} className="flex h-full flex-1 flex-col justify-end" title={`${h.bucket} words: ${fmt.pct(h.share, 0)} of sentences`}>
                <motion.span className="block rounded-t-[3px] bg-violet/70" initial={{ height: 0 }} animate={{ height: `${(h.share / histMax) * 100}%` }} transition={{ duration: 0.6, delay: 0.1 + i * 0.05, ease: EASE }} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex gap-[5px] text-center font-mono text-[10px] text-muted">{t.sentence_length_hist.map((h) => <span key={h.bucket} className="flex-1">{h.bucket}</span>)}</div>
          <p className="mt-2 font-mono text-[11.5px] text-ink">mean {t.sentence_length_mean} · sd {t.sentence_length_sd} words</p>
        </section>
        <section>
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Punctuation / 100 words</p>
          <ul className="mt-3 space-y-[6px]">
            {PUNCT.map((p, i) => {
              const val = t.punctuation_per_100_words[p.k];
              return (
                <li key={p.k} className="grid grid-cols-[70px_1fr_34px] items-center gap-2 text-[11.5px]">
                  <span className="text-ink-2">{p.label}</span>
                  <span className="h-1.5 overflow-hidden rounded-full bg-bg-subtle">
                    <motion.span className="block h-full rounded-full bg-violet" initial={{ width: 0 }} animate={{ width: `${(val / punctMax) * 100}%` }} transition={{ duration: 0.7, delay: 0.1 + i * 0.04, ease: EASE }} />
                  </span>
                  <span className={cn("text-right font-mono", val === 0 ? "text-[#c2381b]" : "text-muted")}>{val.toFixed(1)}</span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { k: "Contractions", v: `${t.contractions_per_100_words} / 100w` },
          { k: "First person", v: `${t.first_person_per_100_words} / 100w` },
          { k: "Reading grade", v: String(t.reading_grade) },
          { k: "Sentences / para", v: String(t.paragraph_sentences_mean) },
          { k: "Opens with", v: human(t.opens_with) },
          { k: "Ends on", v: human(t.endings) },
          { k: "Reveals with", v: human(t.reveals_with) },
          { k: "Dashes · steps", v: `${t.uses_em_dash ? "uses" : "no"} dashes · ${t.numbered_steps ? "numbered" : "no"} steps` },
        ].map((x, i) => (
          <motion.div key={x.k} className="rounded-xl bg-bg-subtle px-3 py-2.5" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.04 }}>
            <p className="text-[10.5px] text-muted">{x.k}</p>
            <p className="mt-0.5 text-[13px] font-medium text-ink">{x.v}</p>
          </motion.div>
        ))}
      </div>

      {t.distinctive_words.length > 0 && (
        <section>
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Distinctive words</p>
          <div className="mt-2 flex flex-wrap gap-1.5">{t.distinctive_words.map((w) => <span key={w} className="rounded-full bg-violet/10 px-2.5 py-1 font-mono text-[12px] text-[#5b3fd6]">{w}</span>)}</div>
        </section>
      )}

      {v.baseline && (
        <section>
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Detect baseline on own samples</p>
          <p className="mt-1 font-display text-[22px] font-semibold tabular-nums text-human">{fmt.pct(v.baseline.ai_likelihood_mean, 1)} <span className="text-[12.5px] font-normal text-muted">mean AI-likelihood</span></p>
          {detectors.length > 0 && (
            <ul className="mt-2 space-y-1.5">
              {detectors.map(([name, val]) => (
                <li key={name} className="grid grid-cols-[90px_1fr_46px] items-center gap-2 text-[12px]">
                  <span className="font-mono text-ink-2">{name}</span>
                  <span className="h-1.5 overflow-hidden rounded-full bg-bg-subtle"><span className="block h-full rounded-full bg-human" style={{ width: `${val * 100}%` }} /></span>
                  <span className="text-right font-mono text-muted">{fmt.pct(val, 1)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {v.style_card && (
        <section className="rounded-2xl bg-[#f6f3ff] p-4 ring-1 ring-inset ring-violet/15">
          <p className="text-[11px] font-medium uppercase tracking-wide text-[#5b3fd6]">Style card</p>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-2">{v.style_card.summary}</p>
          {v.style_card.exemplars.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {v.style_card.exemplars.map((e, i) => <li key={i} className="border-l-2 border-violet/40 pl-3 text-[13px] italic text-ink-2">“{e}”</li>)}
            </ul>
          )}
        </section>
      )}
      <p className="text-[11.5px] text-muted">{v.samples} samples · {fmt.int(v.words)} words · created {ago(v.created).toLowerCase()}</p>
    </div>
  );
}

type Sample = { name: string; text: string; words: number };

/** `createVoice`/`title`/`note`: the web app reuses this with its own client and copy. */
export function NewVoiceModal({ open, onClose, onCreated, createVoice, title, note }: {
  open: boolean; onClose: () => void; onCreated: (v: Voice) => void;
  createVoice?: (body: { name: string; samples: string[]; platforms: (typeof PLATFORMS)[number][] }) => Promise<Voice>; title?: string; note?: string;
}) {
  const { api, env } = useDash();
  const [name, setName] = useState("");
  const [platforms, setPlatforms] = useState<string[]>(["blog"]);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [paste, setPaste] = useState("");
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [fileNote, setFileNote] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const words = samples.reduce((s, f) => s + f.words, 0);
  const problems = [
    samples.length < LIMITS.voice_min_samples && `${LIMITS.voice_min_samples - samples.length} more ${LIMITS.voice_min_samples - samples.length === 1 ? "sample" : "samples"}`,
    samples.length > LIMITS.voice_max_samples && `at most ${LIMITS.voice_max_samples} samples`,
    words < LIMITS.voice_min_words && `${fmt.int(LIMITS.voice_min_words - words)} more words`,
    words > LIMITS.max_words && `under ${fmt.int(LIMITS.max_words)} words in total`,
    !name.trim() && "a name",
  ].filter(Boolean) as string[];
  const ok = problems.length === 0;

  const add = (items: Sample[]) => setSamples((xs) => [...xs, ...items].slice(0, LIMITS.voice_max_samples));
  const addFiles = async (list: FileList | null) => {
    if (!list) return;
    const files = Array.from(list);
    const good = files.filter((f) => /\.(txt|md|markdown)$/i.test(f.name) || f.type.startsWith("text/"));
    setFileNote(good.length < files.length ? "Only .txt and .md files are read in the browser; others were skipped." : null);
    const read = await Promise.all(good.map(async (f) => { const text = (await f.text()).trim(); return { name: f.name, text, words: countWords(text) }; }));
    add(read.filter((r) => r.words > 0));
  };
  const addPaste = () => {
    const text = paste.trim();
    if (!text) return;
    // Blank-line-separated "---" splits several pasted samples at once.
    const parts = text.split(/\n\s*-{3,}\s*\n/).map((p) => p.trim()).filter(Boolean);
    add(parts.map((p, i) => ({ name: `Pasted sample ${samples.length + i + 1}`, text: p, words: countWords(p) })));
    setPaste("");
  };
  const close = () => { onClose(); setTimeout(() => { setName(""); setSamples([]); setPaste(""); setPlatforms(["blog"]); setError(null); setFileNote(null); }, 300); };
  const create = async () => {
    if (!ok || busy) return;
    setBusy(true); setError(null);
    try {
      const body = { name: name.trim(), samples: samples.map((s) => s.text), platforms: platforms as (typeof PLATFORMS)[number][] };
      const v = createVoice ? await createVoice(body) : await api.createVoice(body);
      onCreated(v);
      close();
    } catch (e) { setError(toApiError(e)); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={close} size="lg" title={title ?? `New ${env} voice`}
      icon={<span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#f1edff] text-violet"><AudioLines className="size-5" strokeWidth={1.75} /></span>}
      desc="Samples steer style only. The fact check flags facts in a rewrite that are not in your draft."
      footer={<>
        <p className="mr-auto text-[12px] text-muted">{note ?? (env === "test" ? "Test mode: traits are measured for real; the style card is assembled without a model." : "Live mode builds the style card with a model and counts against your plan’s voices.")}</p>
        <Btn onClick={close}>Cancel</Btn>
        <Btn variant="accent" disabled={!ok || busy} onClick={() => void create()}>{busy && <LoaderCircle className="animate-spin" />}Create voice</Btn>
      </>}>
      <div className="space-y-5">
        {error && <ErrorNote error={error} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="voice-name">
            <input id="voice-name" data-autofocus value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="e.g. Head of Content" className={inputCls} />
          </Field>
          <div>
            <span className="mb-1.5 block text-[12.5px] font-medium text-ink-2">Published on</span>
            <div className="flex flex-wrap gap-1.5">
              {PLATFORMS.map((p) => {
                const on = platforms.includes(p);
                return (
                  <button key={p} type="button" aria-pressed={on} onClick={() => setPlatforms((ps) => (on ? ps.filter((x) => x !== p) : [...ps, p]))}
                    className={cn("h-8 rounded-full px-3 text-[12.5px] font-medium transition-all", on ? "bg-ink text-white" : "bg-white text-ink-2 hairline hover:bg-bg-subtle")}>
                    {PLATFORM_LABEL[p]}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="flex flex-col">
            <label htmlFor="voice-paste" className="mb-1.5 text-[12.5px] font-medium text-ink-2">Paste a sample</label>
            <textarea id="voice-paste" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={"Paste one post, email or newsletter.\nSeparate several with a line of ---"}
              className={cn(inputCls, "h-auto min-h-[148px] flex-1 resize-y py-2.5 leading-relaxed")} />
            <div className="mt-2 flex items-center justify-between text-[12px] text-muted">
              <span className="tabular-nums">{paste.trim() ? `${fmt.int(countWords(paste))} words` : " "}</span>
              <Btn size="sm" onClick={addPaste} disabled={!paste.trim()}><ClipboardPaste strokeWidth={1.75} />Add sample</Btn>
            </div>
          </div>
          <div
            onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); void addFiles(e.dataTransfer.files); }}
            className={cn("relative grid place-items-center rounded-[20px] border-[1.5px] border-dashed p-5 text-center transition-all duration-300", over ? "scale-[1.01] border-accent bg-accent-soft/50" : "border-line-strong bg-bg-subtle/50")}>
            <div>
              <motion.span animate={over ? { y: -4, scale: 1.08 } : { y: 0, scale: 1 }} className="mx-auto grid size-11 place-items-center rounded-2xl bg-white text-accent shadow-[var(--shadow-card)]">
                <CloudUpload className="size-5" strokeWidth={1.75} />
              </motion.span>
              <p className="mt-3 text-[13.5px] font-medium text-ink">Drop .txt or .md files</p>
              <p className="mt-1 text-[12px] text-muted">Read in your browser, one sample per file</p>
              <Btn size="sm" variant="primary" className="mt-3" onClick={() => input.current?.click()}>Choose files</Btn>
              <input ref={input} type="file" multiple accept=".txt,.md,.markdown,text/plain,text/markdown" className="sr-only" tabIndex={-1} onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
            </div>
          </div>
        </div>
        {fileNote && <p className="text-[12px] text-[#9a6200]">{fileNote}</p>}

        <div>
          <div className="mb-2 flex items-center justify-between text-[12.5px]">
            <span className="font-medium text-ink-2 tabular-nums">{samples.length} / {LIMITS.voice_max_samples} samples · {fmt.int(words)} words</span>
            <span className={cn("tabular-nums", ok ? "text-human" : "text-muted")}>{ok ? "Ready to build" : `Needs ${problems.join(", ")}`}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-black/[.06]">
            <motion.div className={cn("h-full rounded-full", words >= LIMITS.voice_min_words && samples.length >= LIMITS.voice_min_samples ? "bg-human" : "bg-accent")} animate={{ width: `${Math.min(100, (words / LIMITS.voice_min_words) * 100)}%` }} transition={{ duration: 0.5, ease: EASE }} />
          </div>
          <ul className="mt-3 max-h-[200px] space-y-1.5 overflow-y-auto">
            <AnimatePresence initial={false}>
              {samples.map((f, i) => (
                <motion.li key={f.name + i} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.25 }} className="overflow-hidden">
                  <div className="flex items-center gap-3 rounded-xl bg-white px-3 py-2 hairline">
                    <FileText className="size-4 shrink-0 text-muted" strokeWidth={1.75} />
                    <span className="min-w-0 flex-1 truncate text-[13px] text-ink">{f.name} <span className="text-muted">· {f.text.slice(0, 60)}…</span></span>
                    <span className="text-[12px] tabular-nums text-muted">{fmt.int(f.words)} words</span>
                    <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setSamples((fs) => fs.filter((_, j) => j !== i))} className="grid size-6 place-items-center rounded-full text-muted hover:bg-black/[.05] hover:text-ink"><X className="size-3.5" /></button>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </div>
      </div>
    </Modal>
  );
}
