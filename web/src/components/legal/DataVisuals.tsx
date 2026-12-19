"use client";
import { motion, useReducedMotion } from "motion/react";
import { Check, Cpu, Hourglass, Lock, Send, Trash2, Webhook, X } from "lucide-react";
import { cn } from "@/lib/cn";

const EASE = [0.22, 1, 0.36, 1] as const;

/* ---------- small pieces ---------- */

/** A stack of grey "text lines" that stands in for a draft. */
function Lines({ tone, n = 4, faded }: { tone: "ink" | "accent" | "ghost"; n?: number; faded?: boolean }) {
  const w = ["100%", "92%", "97%", "64%", "88%"];
  return (
    <div className={cn("space-y-1.5", faded && "opacity-0")}>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className={cn("block h-[5px] rounded-full",
          tone === "ink" && "bg-ink/20", tone === "accent" && "bg-accent/45", tone === "ghost" && "border border-dashed border-line-strong")}
          style={{ width: w[i % w.length] }} />
      ))}
    </div>
  );
}

type Step = { icon: React.ElementType; label: string; sub: string; when: string; visual: React.ReactNode; tone?: "end" };

function Track({ steps, loop }: { steps: Step[]; loop: number }) {
  const reduce = useReducedMotion();
  return (
    <div className="relative">
      {/* connector (desktop) */}
      <div aria-hidden className="absolute left-[10%] right-[10%] top-[27px] hidden h-px bg-line-strong md:block" />
      {!reduce && (
        <motion.span aria-hidden className="absolute top-[24px] hidden size-[7px] rounded-full bg-accent md:block"
          initial={{ left: "10%", opacity: 0 }} animate={{ left: ["10%", "90%"], opacity: [0, 1, 1, 0] }}
          transition={{ duration: loop, ease: "easeInOut", repeat: Infinity, repeatDelay: 0.8, times: [0, 0.1, 0.9, 1] }} />
      )}
      {/* connector (mobile) */}
      <div aria-hidden className="absolute bottom-6 left-[27px] top-6 w-px bg-line-strong md:hidden" />
      <ol className={cn("relative grid gap-5 md:gap-4", steps.length === 4 ? "md:grid-cols-4" : "md:grid-cols-5")}>
        {steps.map((s, i) => (
          <motion.li key={s.label} initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.55, ease: EASE, delay: i * 0.09 }}
            className="flex gap-4 md:flex-col md:items-center md:gap-0 md:text-center">
            <span className={cn("relative z-10 grid size-[54px] shrink-0 place-items-center rounded-2xl ring-[6px] ring-white",
              s.tone === "end" ? "bg-ink text-white" : "bg-white text-accent shadow-[var(--shadow-card)] hairline")}>
              <s.icon className="size-5" strokeWidth={1.75} aria-hidden />
            </span>
            <div className="min-w-0 flex-1 md:mt-4 md:flex md:w-full md:flex-col">
              <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted">{s.when}</p>
              <p className="mt-1 font-display text-[16px] font-semibold tracking-[-0.01em] text-ink">{s.label}</p>
              <p className="mt-1 text-[13px] leading-snug text-muted md:mb-3">{s.sub}</p>
              <div className="mt-3 rounded-xl bg-white p-3 text-left hairline md:mx-auto md:mt-auto md:w-full md:max-w-[180px]"><div className="contents">{s.visual}</div></div>
            </div>
          </motion.li>
        ))}
      </ol>
    </div>
  );
}

function Tag({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "human" | "accent" | "ink" }) {
  return (
    <span className={cn("mt-2.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10.5px] font-medium",
      tone === "neutral" && "bg-bg-subtle text-ink-2", tone === "human" && "bg-human/10 text-human",
      tone === "accent" && "bg-accent-soft text-accent-ink", tone === "ink" && "bg-ink text-white")}>{children}</span>
  );
}

/* ---------- API ---------- */

export function ApiLifecycle({ ttl }: { ttl: number }) {
  const steps: Step[] = [
    { icon: Send, when: "POST", label: "Request", sub: "Your text arrives over HTTPS.", visual: <><Lines tone="ink" n={3} /><Tag>/v1/rewrite</Tag></> },
    { icon: Cpu, when: "202", label: "Job runs", sub: "The input is kept only while the job is queued or running, then deleted.", visual: <><Lines tone="ink" n={3} /><Tag tone="accent">job_01JD…</Tag></> },
    { icon: Lock, when: `≤ ${ttl} min`, label: "Held, encrypted", sub: "Only the finished result waits, and only until collected. Our database host encrypts it at rest.", visual: <><Lines tone="accent" n={3} /><Tag tone="accent">encrypted</Tag></> },
    { icon: Webhook, when: "Delivered", label: "Webhook or GET", sub: "Your webhook receives it, or you fetch it once.", visual: <><Lines tone="accent" n={3} /><Tag tone="human">200 OK</Tag></> },
    { icon: Trash2, when: "Then", label: "Deleted", sub: `Gone from our database. Uncollected results go after ${ttl} min.`, tone: "end", visual: <><Lines tone="ghost" n={3} /><Tag tone="ink">deleted</Tag></> },
  ];
  return <Track steps={steps} loop={4} />;
}

/** 0–60 minute window: when a result is usually collected vs the hard limit. */
export function TtlBar({ ttl }: { ttl: number }) {
  const reduce = useReducedMotion();
  const ticks = [0, 15, 30, 45, 60].filter((t) => t <= ttl);
  return (
    <div className="rounded-[24px] bg-night p-6 text-night-ink sm:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-display text-[17px] font-semibold">How long an API result can exist</p>
        <p className="inline-flex items-center gap-1.5 text-[13px] text-night-muted"><Hourglass className="size-3.5" strokeWidth={1.75} aria-hidden /> Hard limit: {ttl} minutes</p>
      </div>
      <div className="relative mt-8 h-3 rounded-full bg-white/8 ring-1 ring-inset ring-white/10">
        <motion.div className="absolute inset-y-0 left-0 rounded-full bg-white/30"
          initial={{ width: reduce ? "100%" : "0%" }} whileInView={{ width: "100%" }} viewport={{ once: true }} transition={{ duration: 1.6, ease: EASE }} />
        <span className="absolute -top-7 left-0 rounded-md bg-human/20 px-1.5 py-0.5 font-mono text-[10.5px] text-[#7BE0B5]">deleted on delivery</span>
        <span className="absolute -top-1 left-[1.5%] h-5 w-0.5 rounded bg-[#7BE0B5]" aria-hidden />
        <span className="absolute -top-1 right-0 h-5 w-0.5 rounded bg-white" aria-hidden />
      </div>
      <div className="mt-2 flex justify-between font-mono text-[11px] text-night-muted">
        {ticks.map((t) => <span key={t}>{t} min</span>)}
      </div>
      <p className="mt-5 text-[13.5px] leading-relaxed text-night-muted">
        The result is deleted as soon as your webhook receives it or you fetch it. If nobody collects it, it is deleted at {ttl} minutes.
      </p>
    </div>
  );
}

/* ---------- voice profiles ---------- */

export function VoiceDistill() {
  const stats = [
    { k: "Sentence length", v: "avg 14 words, varied", w: 0.72 },
    { k: "Punctuation", v: "few semicolons, no em dashes", w: 0.38 },
    { k: "Phrase habits", v: "short openers, plain verbs", w: 0.61 },
    { k: "Paragraphs", v: "1 to 3 sentences", w: 0.84 },
  ];
  return (
    <div className="grid items-center gap-4 md:grid-cols-[1fr_auto_1.15fr]">
      <div className="rounded-2xl bg-white p-4 hairline">
        <p className="text-[12px] font-medium uppercase tracking-[0.06em] text-muted">Your samples</p>
        <div className="mt-3 space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="relative rounded-lg bg-bg-subtle p-2.5">
              <Lines tone="ink" n={2} />
              <span className="absolute inset-0 grid place-items-center">
                <span className="h-px w-[88%] rotate-[-4deg] bg-ai/70" />
              </span>
            </div>
          ))}
        </div>
        <p className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ai"><X className="size-3.5" strokeWidth={2.25} aria-hidden /> Deleted after the profile is built</p>
      </div>
      <div aria-hidden className="mx-auto grid size-10 place-items-center rounded-full bg-ink text-white md:rotate-0">
        <span className="text-[18px] leading-none md:hidden">↓</span><span className="hidden text-[18px] leading-none md:inline">→</span>
      </div>
      <div className="rounded-2xl bg-white p-4 shadow-[var(--shadow-card)] hairline">
        <p className="flex items-center justify-between gap-2 text-[12px] font-medium uppercase tracking-[0.06em] text-muted">What the profile keeps <span className="rounded-md bg-mixed/12 px-1.5 py-0.5 font-mono text-[10px] tracking-wider text-[#92560A]">Example</span></p>
        <ul className="mt-3 space-y-3">
          {stats.map((s, i) => (
            <li key={s.k}>
              <div className="flex items-baseline justify-between gap-3 text-[13px]"><span className="font-medium text-ink">{s.k}</span><span className="truncate text-[12px] text-muted">{s.v}</span></div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-bg-subtle">
                <motion.div className="h-full rounded-full bg-accent" initial={{ width: 0 }} whileInView={{ width: `${s.w * 100}%` }} viewport={{ once: true }} transition={{ duration: 0.9, ease: EASE, delay: 0.1 + i * 0.08 }} />
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-human"><Check className="size-3.5" strokeWidth={2.25} aria-hidden /> Style measurements, plus a few short excerpts at most</p>
      </div>
    </div>
  );
}
