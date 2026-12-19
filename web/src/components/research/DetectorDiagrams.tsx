"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";

const EASE = [0.22, 1, 0.36, 1] as const;
const C = { ai: "var(--ai)", human: "var(--human)", mixed: "var(--mixed)", accent: "var(--accent)", ink: "var(--ink)", muted: "var(--muted)", line: "var(--line-strong)" };
const T = { fontSize: 11.5, fill: "var(--muted)", fontFamily: "var(--font-sans)" } as const;

function seq(seed: number, n: number, lo: number, hi: number) {
  let s = seed;
  return Array.from({ length: n }, () => {
    s = (s * 16807) % 2147483647;
    return lo + ((s - 1) / 2147483646) * (hi - lo);
  });
}

const svgCls = "mx-auto h-auto w-full max-w-[560px] overflow-visible";

/* 1 — Statistical: per-token surprise. Even, low surprise reads as machine-like. */
export function PerplexityDiagram() {
  const reduce = useReducedMotion();
  const rows = [
    { label: "AI draft", sub: "default assistant", bars: seq(3, 18, 5, 13), verdict: "Flagged", color: C.ai, tone: C.ai },
    { label: "Human, non-native", sub: "careful, plain English", bars: seq(11, 18, 6, 17), verdict: "Flagged", color: C.mixed, tone: C.ai, fp: true },
    { label: "Human, native", sub: "loose, idiomatic", bars: seq(7, 18, 4, 46), verdict: "Passes", color: C.human, tone: C.human },
  ];
  const X0 = 112, STEP = 11.5, BW = 7.5;
  return (
    <svg viewBox="0 0 400 252" className={svgCls} role="img" aria-label="Per-token surprise for three texts. The AI draft and the non-native human text both show low, even surprise and are flagged; the native human text is spiky and passes.">
      {rows.map((r, ri) => {
        const base = 70 + ri * 80;
        const mean = r.bars.reduce((a, b) => a + b, 0) / r.bars.length;
        return (
          <g key={r.label}>
            <text x={0} y={base - 22} {...T} fill="var(--ink)" fontWeight={600}>{r.label}</text>
            <text x={0} y={base - 7} {...T} fontSize={10.5}>{r.sub}</text>
            <line x1={X0 - 4} x2={X0 + 18 * STEP} y1={base} y2={base} stroke={C.line} />
            {r.bars.map((h, i) => (
              <motion.rect key={i} x={X0 + i * STEP} y={base - h} width={BW} height={h} rx={2} fill={r.color} fillOpacity={0.85}
                style={{ transformBox: "fill-box", transformOrigin: "bottom" }}
                initial={reduce ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.6, delay: 0.1 + ri * 0.15 + i * 0.025, ease: EASE }} />
            ))}
            <motion.line x1={X0 - 4} x2={X0 + 18 * STEP} y1={base - mean} y2={base - mean} stroke="var(--ink)" strokeDasharray="3 3" strokeOpacity={0.5}
              initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8, delay: 0.7 + ri * 0.15 }} />
            <motion.g initial={reduce ? false : { opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5, delay: 1 + ri * 0.15 }}>
              <rect x={326} y={base - 30} width={74} height={22} rx={11} fill={r.tone} fillOpacity={0.12} />
              <text x={363} y={base - 15.5} textAnchor="middle" {...T} fontSize={11} fontWeight={600} fill={r.tone}>{r.verdict}</text>
              {r.fp && <text x={363} y={base + 2} textAnchor="middle" {...T} fontSize={10}>false positive</text>}
            </motion.g>
          </g>
        );
      })}
      {/* reading head */}
      {!reduce && (
        <motion.rect y={14} width={2} height={230} rx={1} fill={C.accent} fillOpacity={0.35}
          initial={{ x: X0 - 4 }} animate={{ x: [X0 - 4, X0 + 18 * STEP] }} transition={{ duration: 3.2, repeat: Infinity, ease: "linear", repeatDelay: 0.6 }} />
      )}
      <text x={X0} y={248} {...T} fontSize={10}>surprise per word →  dashed line = average</text>
    </svg>
  );
}

/* 2 — Trained classifier: a learned boundary around the default-assistant voice. */
export function ClassifierDiagram() {
  const reduce = useReducedMotion();
  const hx = seq(5, 13, 50, 150), hy = seq(9, 13, 150, 225);
  const ax = seq(13, 13, 240, 355), ay = seq(17, 13, 35, 110);
  const polished = [[148, 78], [178, 98], [206, 116]];
  const tuned = [{ from: [300, 70], to: [120, 190] }, { from: [270, 95], to: [90, 175] }, { from: [330, 55], to: [140, 210] }];
  return (
    <svg viewBox="0 0 400 252" className={svgCls} role="img" aria-label="A scatter of texts with a learned boundary. Default-assistant text sits on one side and human text on the other. Lightly polished human text lands on the AI side, while AI text tuned to one author moves across to the human side.">
      <rect x={10} y={10} width={380} height={232} rx={14} fill="white" stroke="var(--line)" />
      <motion.path d="M24,22 C150,52 210,190 380,232" fill="none" stroke="var(--ink)" strokeWidth={1.5} strokeDasharray="5 5"
        initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2, ease: EASE }} />
      <text x={300} y={168} {...T} fontSize={10.5} transform="rotate(32 300 168)">learned boundary</text>
      {hx.map((x, i) => (
        <motion.circle key={`h${i}`} cx={x} cy={hy[i]} r={5} fill={C.human} fillOpacity={0.85}
          initial={reduce ? false : { scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.3 + i * 0.03, type: "spring", stiffness: 300, damping: 18 }} />
      ))}
      {ax.map((x, i) => (
        <motion.circle key={`a${i}`} cx={x} cy={ay[i]} r={5} fill={C.ai} fillOpacity={0.85}
          initial={reduce ? false : { scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.4 + i * 0.03, type: "spring", stiffness: 300, damping: 18 }} />
      ))}
      {polished.map(([x, y], i) => (
        <motion.g key={`p${i}`} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 + i * 0.1 }}>
          <circle cx={x} cy={y} r={9} fill="none" stroke={C.mixed} strokeOpacity={0.5} />
          <circle cx={x} cy={y} r={5} fill={C.mixed} />
        </motion.g>
      ))}
      {tuned.map((t, i) => (
        <motion.circle key={`t${i}`} r={5} fill="white" stroke={C.ai} strokeWidth={2}
          initial={{ cx: t.from[0], cy: t.from[1] }}
          animate={reduce ? { cx: t.to[0], cy: t.to[1] } : { cx: [t.from[0], t.to[0]], cy: [t.from[1], t.to[1]] }}
          transition={reduce ? { duration: 0 } : { duration: 2.2, delay: 1.4 + i * 0.15, repeat: Infinity, repeatType: "reverse", repeatDelay: 1.4, ease: EASE }} />
      ))}
      <text x={252} y={30} {...T} fontWeight={600} fill={C.ai}>Default assistant</text>
      <text x={30} y={236} {...T} fontWeight={600} fill={C.human}>Human</text>
      <text x={128} y={58} {...T} fontSize={10.5} fill="#92560A">lightly polished human</text>
      <g transform="translate(166 236)">
        <circle cx={0} cy={-4} r={4.5} fill="white" stroke={C.ai} strokeWidth={2} />
        <text x={10} y={0} {...T} fontSize={10.5}>AI text tuned to one author</text>
      </g>
    </svg>
  );
}

/* 3 — Watermark: keyed "green list" tokens, washed out by one paraphrase. */
export function WatermarkDiagram() {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setPhase((p) => 1 - p), 2800);
    return () => clearInterval(t);
  }, [reduce]);
  const COLS = 8, ROWS = 5;
  const keyed = seq(21, COLS * ROWS, 0, 1).map((v) => v < 0.68);
  const survived = new Set([4, 17, 31]);
  const green = (i: number) => (phase === 0 ? keyed[i] : survived.has(i));
  const share = phase === 0 ? keyed.filter(Boolean).length / keyed.length : survived.size / keyed.length;
  return (
    <svg viewBox="0 0 400 252" className={svgCls} role="img" aria-label="A grid of words. In generated text most words fall on a secret green list; after one paraphrase pass almost none do, and the watermark is no longer detected.">
      <g transform="translate(0 6)">
        <rect x={0} y={0} width={22} height={22} rx={6} fill={C.accent} fillOpacity={0.12} />
        <path d="M8 12.5a3 3 0 1 1 2.6-1.5l5 5-1.5 1.5-1-1-1 1-1-1 1-1-1.8-1.8A3 3 0 0 1 8 12.5Z" fill="none" stroke={C.accent} strokeWidth={1.4} strokeLinejoin="round" />
        <text x={30} y={15} {...T} fill="var(--ink)" fontWeight={600}>Secret key → green list of words</text>
      </g>
      <AnimatePresence mode="wait" initial={false}>
        <motion.text key={phase} x={400} y={21} textAnchor="end" {...T} fontWeight={600} fill={phase === 0 ? C.accent : C.ai}
          initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} transition={{ duration: 0.35 }}>
          {phase === 0 ? "Generated with watermark" : "After one paraphrase"}
        </motion.text>
      </AnimatePresence>
      {Array.from({ length: COLS * ROWS }, (_, i) => {
        const x = (i % COLS) * 50, y = 40 + Math.floor(i / COLS) * 32;
        const on = green(i);
        const w = 28 + ((i * 7) % 12);
        return (
          <g key={i}>
            <motion.rect x={x} y={y} width={44} height={24} rx={7}
              animate={{ fill: on ? "rgba(43,91,255,.14)" : "rgba(11,27,63,.04)", stroke: on ? "rgba(43,91,255,.45)" : "rgba(11,27,63,.08)" }}
              transition={{ duration: 0.5, delay: reduce ? 0 : (i % COLS) * 0.03 + Math.floor(i / COLS) * 0.04 }} />
            <motion.rect x={x + 8} y={y + 10.5} width={w} height={3} rx={1.5}
              animate={{ fill: on ? "rgba(43,91,255,.8)" : "rgba(11,27,63,.22)" }} transition={{ duration: 0.5 }} />
          </g>
        );
      })}
      <text x={0} y={222} {...T} fontSize={10.5}>green-list share</text>
      <rect x={0} y={230} width={400} height={8} rx={4} fill="rgba(11,27,63,.06)" />
      <motion.rect x={0} y={230} width={400} height={8} rx={4} style={{ transformBox: "fill-box", transformOrigin: "left" }} initial={false} animate={{ scaleX: share, fill: phase === 0 ? C.accent : C.ai }} transition={{ duration: 0.8, ease: EASE }} />
      <line x1={400 * 0.5} x2={400 * 0.5} y1={226} y2={242} stroke="var(--ink)" strokeOpacity={0.4} strokeDasharray="2 2" />
      <text x={400 * 0.5 + 4} y={222} {...T} fontSize={10}>chance</text>
    </svg>
  );
}

/* 4 — Structure: the shape of the argument, not the words. */
export function StructureDiagram() {
  const reduce = useReducedMotion();
  const blocks = [
    { y: 22, label: "Thesis, announced up front", hot: true },
    { y: 56, label: "“The old way vs the new way”", hot: true },
    { y: 90, label: "Body section", hot: false },
    { y: 124, label: "Summary section", hot: true },
    { y: 158, label: "Close restates the thesis", hot: true },
    { y: 196, label: "No next step for the reader", hot: true, dashed: true },
  ];
  const features = ["Thesis up front", "Old vs new", "Summary", "Restated close", "No action"];
  return (
    <svg viewBox="0 0 400 252" className={svgCls} role="img" aria-label="An outline of a typical AI-shaped post. Five structural patterns light up a feature vector that a structure classifier reads.">
      <rect x={4} y={8} width={214} height={236} rx={14} fill="white" stroke="var(--line)" />
      {blocks.map((b, i) => (
        <motion.g key={b.label} initial={reduce ? false : { opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5, delay: 0.1 + i * 0.1, ease: EASE }}>
          <rect x={16} y={b.y} width={190} height={26} rx={7}
            fill={b.dashed ? "none" : b.hot ? "rgba(194,65,12,.08)" : "rgba(11,27,63,.04)"}
            stroke={b.hot ? "rgba(194,65,12,.45)" : "rgba(11,27,63,.08)"} strokeDasharray={b.dashed ? "4 4" : undefined} />
          <text x={26} y={b.y + 17} {...T} fontSize={11} fill={b.hot ? "#B03A0B" : "var(--muted)"}>{b.label}</text>
        </motion.g>
      ))}
      <motion.path d="M206,35 C244,35 244,171 206,171" fill="none" stroke={C.ai} strokeWidth={1.5}
        initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, delay: 0.8, ease: EASE }} />
      <motion.path d="M212,166 L206,171 L212,176" fill="none" stroke={C.ai} strokeWidth={1.5}
        initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.6 }} />
      <text x={244} y={107} {...T} fontSize={10.5} fill={C.ai}>restates</text>

      <text x={300} y={20} {...T} fontSize={10.5} textAnchor="middle">what the classifier reads</text>
      {features.map((f, i) => (
        <motion.g key={f} initial={reduce ? false : { opacity: 0.3 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, delay: 1.2 + i * 0.12 }}>
          <motion.rect x={262} y={32 + i * 34} width={128} height={26} rx={7}
            initial={reduce ? false : { fill: "rgba(11,27,63,.04)" }} animate={{ fill: "rgba(194,65,12,.14)" }} transition={{ duration: 0.4, delay: 1.2 + i * 0.12 }} />
          <circle cx={276} cy={45 + i * 34} r={4} fill={C.ai} />
          <text x={288} y={49 + i * 34} {...T} fontSize={11} fill="var(--ink)">{f}</text>
        </motion.g>
      ))}
      <motion.text x={326} y={222} textAnchor="middle" {...T} fontSize={12} fontWeight={700} fill="var(--ink)"
        initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2 }}>5 of 5 → AI-shaped</motion.text>
      <motion.text x={326} y={238} textAnchor="middle" {...T} fontSize={10}
        initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2.1 }}>rewording leaves this intact</motion.text>
    </svg>
  );
}
