"use client";
import { AnimatePresence, motion } from "motion/react";
import { AtSign, Briefcase, Check, FileText, Fingerprint, Mail, ShieldCheck } from "lucide-react";
import { personaById, type PersonaId } from "@/components/home/personas";
import { cn } from "@/lib/cn";
import { draftSentences } from "@/components/home/content";
import { useLoop } from "@/components/home/useLoop";
import { compose, platforms, splitFacts, type Platform } from "./rewriteData";

const EASE = [0.22, 1, 0.36, 1] as const;
const ICON: Record<Platform, typeof Mail> = { blog: FileText, x: AtSign, linkedin: Briefcase, email: Mail };
/** Each platform is shown with the example voice that most often writes there. */
const VOICE_FOR: Record<Platform, PersonaId> = { x: "founder", linkedin: "exec", email: "newsletter", blog: "creator" };

export function RewriteHeroVisual() {
  const { ref, index, reduce } = useLoop(platforms.length, 3400, 2);
  const p = platforms[index].id;
  const persona = personaById(VOICE_FOR[p]);
  const out = compose(persona.id, p, "standard");
  const Icon = ICON[p];

  return (
    <div ref={ref} className="relative mx-auto grid max-w-[1040px] items-center gap-6 md:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)] md:gap-0">
      {/* draft (behind) */}
      <motion.div className="relative rounded-[24px] border border-line bg-white p-6 md:translate-x-8 md:-rotate-2"
        initial={reduce ? false : { opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 1, delay: 0.4, ease: EASE }}>
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-medium tracking-wider text-muted uppercase">Draft · AI-assisted</p>
          <span className="rounded-full bg-[#FCEDE5] px-2 py-0.5 text-[11px] font-medium text-[#B03A0B]">AI-detector score 94%</span>
        </div>
        <p className="mt-3 text-[14px] leading-[1.75] text-muted">
          {draftSentences.map((s, i) => (
            <span key={i} className={cn("rounded [box-decoration-break:clone]", s.heat > 0.9 && "bg-ai/10 text-[#9b2c14]")}>{s.draft} </span>
          ))}
        </p>
      </motion.div>

      {/* output (front) */}
      <motion.div className="relative z-10 rounded-[24px] border border-line bg-white shadow-[var(--shadow-float)]"
        initial={reduce ? false : { opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, delay: 0.55, ease: EASE }}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <div className="flex gap-1">
            {platforms.map((x) => (
              <span key={x.id} className={cn("relative rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors duration-300", x.id === p ? "text-white" : "text-muted")}>
                {x.id === p && <motion.span layoutId="rh-pill" className="absolute inset-0 rounded-full bg-ink" transition={{ duration: 0.45, ease: EASE }} />}
                <span className="relative">{x.label}</span>
              </span>
            ))}
          </div>
          <span className="hidden items-center gap-1.5 text-[12px] text-ink-2 sm:inline-flex"><Fingerprint className="size-3.5 text-caption" /> {persona.name} <span className="text-muted">· example</span></span>
        </div>
        <div className="relative min-h-[250px] p-6">
          <AnimatePresence mode="wait">
            <motion.div key={p} initial={{ opacity: 0, y: 10, filter: "blur(4px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.45, ease: EASE }}>
              <p className="mb-3 flex items-center gap-1.5 text-[11.5px] text-muted"><Icon className="size-3.5" /> {platforms[index].hint}</p>
              {out.subject && <p className="mb-3 text-[13.5px]"><span className="text-muted">Subject: </span><b className="font-semibold text-ink">{out.subject}</b></p>}
              {out.title && <p className="mb-2 font-display text-[21px] font-semibold tracking-[-0.02em] text-ink">{out.title}</p>}
              <p className="mb-2 flex items-center gap-1.5 text-[11.5px] font-medium text-caption sm:hidden"><Fingerprint className="size-3.5" /> {persona.name} · example voice</p>
              <div className="space-y-2.5 text-[15px] leading-[1.7] whitespace-pre-line text-ink">
                {out.blocks.map((b, i) => (
                  <p key={i}>{splitFacts(b).map((x, j) => x.fact
                    ? <span key={j} className="rounded-[4px] bg-[#E3F3EC] px-0.5 font-medium text-human">{x.t}</span>
                    : <span key={j}>{x.t}</span>)}</p>
                ))}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 border-t border-line px-5 py-3 text-[11.5px]">
          <ShieldCheck className="size-3.5 text-human" />
          {["14 days", "$32,960", "link"].map((f) => (
            <span key={f} className="inline-flex items-center gap-1 rounded-full bg-[#E3F3EC] px-2 py-0.5 font-mono text-[#0A7A50]"><Check className="size-3" strokeWidth={3} />{f}</span>
          ))}
          <span className="ml-auto text-muted">AI-detector score 94% → <b className="font-semibold text-human">{Math.round(out.score * 100)}%</b></span>
        </div>
      </motion.div>
    </div>
  );
}
