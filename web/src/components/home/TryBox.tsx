"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { API_BASE } from "@/lib/client";
import { cn } from "@/lib/cn";
import { countWords, saveTryDraft } from "@/lib/try-draft";
import { trackEvent } from "@/lib/consent";
import { GoogleIcon, MicrosoftIcon } from "@/components/auth/ProviderIcons";
import { Reveal } from "@/components/ui/Reveal";
import { FREE_TRY_WORDS } from "./home";

type Signal = { id: string; label: string; why: string; match?: string };
type Preview = { words: number; sentences: { start: number; end: number; signals: Signal[] }[]; structure: { feature: string; label: string }[] };

/**
 * The public signal preview: the engine's rule-based checker (no models, no scores, nothing stored) names what reads
 * as AI in the pasted draft, before anyone signs in. Debounced; a failed call just shows nothing.
 */
function usePreview(text: string) {
  const [state, setState] = useState<{ for: string; preview: Preview | null; checking: boolean }>({ for: "", preview: null, checking: false });
  const seq = useRef(0);
  const enough = countWords(text) >= 12;
  useEffect(() => {
    if (!enough) return;
    const mine = ++seq.current;
    const ctrl = new AbortController();
    // Debounced: mark "checking" and call the preview only after typing pauses, never on every keystroke.
    const t = setTimeout(async () => {
      setState((p) => ({ ...p, checking: true }));
      try {
        const res = await fetch(`${API_BASE}/public/v1/signals`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, platform: "blog" }), signal: ctrl.signal });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as Preview;
        if (seq.current === mine) setState({ for: text, preview: data, checking: false });
      } catch { if (seq.current === mine) setState({ for: text, preview: null, checking: false }); }
    }, 650);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [text, enough]);
  // The preview belongs to the text it was computed for; while the draft is too short there is none.
  const current = enough && state.for === text ? state.preview : null;
  return { preview: current, checking: enough && state.checking && state.for !== text, settled: enough && state.for === text };
}

/** Distinct signals found, in reading order, each with the first matched phrase. */
function found(p: Preview | null): Signal[] {
  if (!p) return [];
  const seen = new Map<string, Signal>();
  for (const s of p.sentences) for (const sig of s.signals) if (!seen.has(sig.id)) seen.set(sig.id, sig);
  return [...seen.values()];
}

/** "Try it on your own draft": paste up to 300 words, see what reads as AI at once, then sign in and rewrite it free. */
export function TryBox() {
  const id = useId();
  const router = useRouter();
  const [text, setText] = useState("");
  const n = countWords(text);
  const over = n > FREE_TRY_WORDS;
  const ready = n > 0 && !over;
  const { preview, checking, settled } = usePreview(text);
  const signals = found(preview);
  const flaggedSentences = preview ? preview.sentences.filter((s) => s.signals.length).length : 0;

  const go = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    saveTryDraft(text);
    trackEvent("try_box_submit", { words: n }); // the tracker buckets the count to tens; the text itself never leaves the browser
    router.push("/signup?next=/app");
  };

  return (
    <section id="try" className="scroll-mt-20 py-24 sm:py-32">
      <div className="container-x flex flex-col items-center">
        <Reveal className="text-center">
          <h2 className="h-display">Try it on your own draft.</h2>
          <p className="mt-3.5 text-[17px] text-muted text-balance sm:text-[19px]">
            Paste up to {FREE_TRY_WORDS} words. We show what reads as AI right away. Sign in with Google or Microsoft and the rewrite is free.
          </p>
        </Reveal>
        <Reveal delay={0.08} className="mt-10 w-full max-w-[820px]">
          <form onSubmit={go} className="overflow-hidden rounded-[24px] border border-line bg-white shadow-[var(--shadow-float)]">
            <label htmlFor={`${id}-draft`} className="sr-only">Your AI draft</label>
            <textarea id={`${id}-draft`} value={text} onChange={(e) => setText(e.target.value)} rows={8}
              placeholder="Paste an AI draft: a LinkedIn post, an email, a blog intro…"
              className="block w-full resize-y bg-transparent px-6 pt-6 pb-4 text-[17px] leading-[1.6] text-ink outline-none placeholder:text-caption sm:px-8 sm:pt-8" />

            <AnimatePresence initial={false}>
              {settled && (
                <motion.div key="signals" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
                  <div className="border-t border-line bg-bg-subtle px-6 py-4 sm:px-8" aria-live="polite">
                    {preview && signals.length > 0 ? (
                      <>
                        <p className="text-[13px] font-semibold text-ink">
                          Reads as AI in {flaggedSentences} of {preview!.sentences.length} sentences
                          <span className="font-normal text-caption"> · what a detector sees</span>
                        </p>
                        <ul className="mt-2.5 flex flex-wrap gap-2">
                          {signals.map((s) => (
                            <li key={s.id} title={s.why} className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[12.5px] text-ink-2 hairline">
                              <span className="size-1.5 shrink-0 rounded-full bg-ai" aria-hidden />
                              <span className="font-medium">{s.label}</span>
                              {s.match && <span className="truncate text-caption">“{s.match.length > 42 ? s.match.slice(0, 40) + "…" : s.match}”</span>}
                            </li>
                          ))}
                        </ul>
                      </>
                    ) : (
                      <p className="text-[13px] text-caption">{preview ? "No named AI patterns in this draft. The rewrite still checks the detector score and your facts." : "Preview unavailable right now. The rewrite still checks the detector score and your facts."}</p>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="flex flex-col gap-4 border-t border-line px-6 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
              <p className={cn("text-[14px] tabular-nums", over ? "font-medium text-ai" : "text-caption")} aria-live="polite">
                {over
                  ? <>{n} words. The free try covers {FREE_TRY_WORDS}. Trim it, or <Link href="/pricing" className="underline underline-offset-2">see plans</Link>.</>
                  : checking ? `${n} / ${FREE_TRY_WORDS} words · checking…` : `${n} / ${FREE_TRY_WORDS} words`}
              </p>
              <button type="submit" disabled={!ready}
                className="inline-flex h-12 items-center justify-center rounded-full bg-accent px-6 text-[16px] font-medium text-white transition-colors hover:bg-accent-ink disabled:cursor-not-allowed disabled:opacity-40">
                Rewrite it free
              </button>
            </div>
          </form>
          <p className="mt-5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-[13px] text-caption sm:text-[14px]">
            <span className="inline-flex items-center gap-1.5"><GoogleIcon className="size-4" /><MicrosoftIcon className="size-4" /> Google or Microsoft on the next step. No card, no password.</span>
            <span>Takes about a minute. Your text is deleted after the job and never used for training.</span>
          </p>
        </Reveal>
      </div>
    </section>
  );
}
