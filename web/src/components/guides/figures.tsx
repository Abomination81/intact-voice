import { ArrowDown, CircleX, Gauge as GaugeIcon } from "lucide-react";
import { appPlans, apiPlans, price } from "@/lib/plans";
import { brand } from "@/lib/brand";
import { cn } from "@/lib/cn";
import { GrowBar, Pop } from "./Grow";
import { money } from "./tokens";

/* ------------------------------------------------------------------ frame */

type Series = { name: string; swatch: string };
type DataTable = { head: string[]; rows: (string | number)[][] };

function Frame({ title, subtitle, legend, source, table, children }: {
  title: string; subtitle?: string; legend?: Series[]; source: React.ReactNode; table?: DataTable; children: React.ReactNode;
}) {
  return (
    <figure className="rounded-3xl bg-white p-5 shadow-[var(--shadow-card)] ring-1 ring-line sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">Figure</p>
          <p className="mt-1.5 font-display text-[17px] leading-snug font-semibold text-ink sm:text-[18px]">{title}</p>
          {subtitle && <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{subtitle}</p>}
        </div>
        {legend && (
          <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[12.5px] text-ink-2" aria-label="Legend">
            {legend.map((s) => (
              <li key={s.name} className="flex items-center gap-1.5"><span aria-hidden className={cn("h-2.5 w-2.5 rounded-[3px]", s.swatch)} />{s.name}</li>
            ))}
          </ul>
        )}
      </div>
      <div className="mt-6">{children}</div>
      <figcaption className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3.5 text-[12px] leading-relaxed text-muted">
        <span className="min-w-0">{source}</span>
        {table && (
          <details className="group text-[12px]">
            <summary className="cursor-pointer list-none rounded-full px-2.5 py-1 font-medium text-ink-2 ring-1 ring-line transition-colors hover:bg-bg-subtle [&::-webkit-details-marker]:hidden">
              <span className="group-open:hidden">Show as table</span><span className="hidden group-open:inline">Hide table</span>
            </summary>
          </details>
        )}
      </figcaption>
      {table && <TableView table={table} />}
    </figure>
  );
}

/** Data table for every chart; hidden until the reader opens "Show as table" (a sibling <details> toggles it via CSS). */
function TableView({ table }: { table: DataTable }) {
  return (
    <div className="hidden overflow-x-auto [figure:has(details[open])_&]:mt-3 [figure:has(details[open])_&]:block">
      <table className="w-full min-w-[420px] text-left text-[12.5px]">
        <thead><tr>{table.head.map((h) => <th key={h} scope="col" className="border-b border-line py-2 pr-3 font-medium text-muted">{h}</th>)}</tr></thead>
        <tbody>{table.rows.map((r, i) => <tr key={i} className="border-b border-line last:border-0">{r.map((c, j) => <td key={j} className="py-2 pr-3 text-ink-2 tabular-nums">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

/** Horizontal bar row: label above, one thin bar per series, value in a fixed right column. */
function BarGroup({ label, bars, max, fmt, delay = 0 }: {
  label: React.ReactNode; bars: { value: number; cls: string; name: string }[]; max: number; fmt: (n: number) => string; delay?: number;
}) {
  return (
    <div>
      <p className="text-[13.5px] leading-snug font-medium text-ink">{label}</p>
      <div className="mt-2 space-y-[3px]">
        {bars.map((b, i) => (
          <div key={b.name} className="grid grid-cols-[minmax(0,1fr)_56px] items-center gap-3">
            <div className="relative h-[11px]">
              <div aria-hidden className="absolute inset-y-[5px] left-0 right-0 bg-line/70" />
              <GrowBar pct={(b.value / max) * 100} delay={delay + i * 0.06} title={`${b.name}: ${fmt(b.value)}`}
                className={cn("relative h-full rounded-r-[4px]", b.cls)} />
            </div>
            <span className="text-right font-mono text-[12.5px] text-ink tabular-nums">{fmt(b.value)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const pct = (n: number) => `${n}%`;
const AI = { name: "AI posts", swatch: "bg-ai" };
const HUMAN = { name: "Human posts", swatch: "bg-human" };

/* ------------------------------------------------------------- readers */

const tells = [
  { label: "The close restates the opening claim", ai: 77, human: 12 },
  { label: "A summary or synthesis stage", ai: 88, human: 27 },
  { label: "No way for the reader to take part", ai: 97, human: 38 },
  { label: "Thesis announced before the first section", ai: 93, human: 51 },
  { label: "Old-way-versus-new-way framing", ai: 76, human: 26 },
];

function ReadersTells() {
  return (
    <Frame title="How often each habit appears" subtitle="Share of 2,250 human and 11,250 AI company blog posts showing the habit"
      legend={[AI, HUMAN]}
      source={<>Source: Sitefire, Sep 4, 2026, reporting SlopShape (arXiv 2609.15369).</>}
      table={{ head: ["Habit", "AI posts", "Human posts"], rows: tells.map((t) => [t.label, pct(t.ai), pct(t.human)]) }}>
      <div className="space-y-5">
        {tells.map((t, i) => (
          <BarGroup key={t.label} label={t.label} max={100} fmt={pct} delay={i * 0.05}
            bars={[{ value: t.ai, cls: "bg-ai", name: "AI posts" }, { value: t.human, cls: "bg-human", name: "Human posts" }]} />
        ))}
      </div>
    </Frame>
  );
}

/* ------------------------------------------------------------ sameness */

// Deterministic scatter for the schematic (not data).
function dots(n: number, spread: number, seed: number) {
  let s = seed;
  const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  return Array.from({ length: n }, () => {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * spread;
    return [50 + Math.cos(a) * d, 50 + Math.sin(a) * d * 0.8] as const;
  });
}

function SamenessDoshi() {
  const alone = dots(26, 40, 7), assisted = dots(26, 19, 11);
  return (
    <Frame title="Better stories, closer together" subtitle="293 writers, eight-sentence stories, with and without GPT-4 story ideas"
      source={<>Source: Doshi and Hauser, Science Advances, Jul 12, 2024. Dot panels are a schematic, not plotted data.</>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl bg-bg-subtle p-4 ring-1 ring-line">
          <p className="text-[12.5px] font-medium text-muted">Each story, rated by judges</p>
          <dl className="mt-3 grid grid-cols-2 gap-3">
            <div><dt className="text-[12.5px] text-ink-2">Novelty</dt><dd className="font-display text-[28px] font-semibold tracking-tight text-human tabular-nums">+8.1%</dd></div>
            <div><dt className="text-[12.5px] text-ink-2">Usefulness</dt><dd className="font-display text-[28px] font-semibold tracking-tight text-human tabular-nums">+9.0%</dd></div>
          </dl>
          <p className="mt-2 text-[12px] leading-relaxed text-muted">With up to five AI ideas, against writing alone.</p>
        </div>
        <div className="rounded-2xl bg-bg-subtle p-4 ring-1 ring-line">
          <p className="text-[12.5px] font-medium text-muted">The stories as a group</p>
          <dl className="mt-3 grid grid-cols-2 gap-3">
            <div><dt className="text-[12.5px] text-ink-2">One AI idea</dt><dd className="font-display text-[28px] font-semibold tracking-tight text-ai tabular-nums">10.7%</dd></div>
            <div><dt className="text-[12.5px] text-ink-2">Five AI ideas</dt><dd className="font-display text-[28px] font-semibold tracking-tight text-ai tabular-nums">8.9%</dd></div>
          </dl>
          <p className="mt-2 text-[12px] leading-relaxed text-muted">Rise in similarity to the other stories, as a share of the human-only range.</p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-4" aria-hidden>
        {[{ k: "Written alone", d: alone, c: "fill-human" }, { k: "With AI ideas", d: assisted, c: "fill-ai" }].map((p) => (
          <div key={p.k} className="rounded-2xl ring-1 ring-line">
            <svg viewBox="0 0 100 80" className="h-[120px] w-full">
              {p.d.map(([x, y], i) => <circle key={i} cx={x} cy={y * 0.8} r="2.4" className={cn(p.c, "stroke-white")} strokeWidth="1" opacity={0.85} />)}
            </svg>
            <p className="border-t border-line px-3 py-2 text-[12px] text-muted">{p.k}</p>
          </div>
        ))}
      </div>
    </Frame>
  );
}

/* --------------------------------------------------------------- drift */

const driftPairs = [
  { what: "Escalation threshold", src: ["Escalate a case after ", "14 days", "."], out: ["Escalate a case after ", "14 weeks", "."] },
  { what: "Review window", src: ["Proposed: a ", "daily 20-minute review", " at the end of the day."], out: ["Review each return ", "within 20 minutes", " of arrival."] },
  { what: "A qualified claim", src: ["", "No measured improvement", " is claimed."], out: ["There is ", "no guarantee", " of improvement."] },
];

function DriftExamples() {
  return (
    <Frame title="Three changes a tone check won't catch" subtitle="Source and rewrite, paraphrased from our test log"
      source={<>Source: our test, Oct 4, 2026. Synthetic source texts; wording shortened for display.</>}>
      <div className="space-y-4">
        {driftPairs.map((p) => (
          <div key={p.what} className="rounded-2xl ring-1 ring-line">
            <p className="border-b border-line px-4 py-2 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">{p.what}</p>
            <div className="space-y-1 px-4 py-3 text-[14.5px] leading-relaxed">
              <p className="text-ink-2"><span className="mr-2 inline-block w-14 font-mono text-[11px] text-muted">Source</span>
                {p.src[0]}<mark className="rounded bg-human/12 px-1 text-human">{p.src[1]}</mark>{p.src[2]}</p>
              <ArrowDown className="ml-[66px] size-3.5 text-muted" strokeWidth={1.75} aria-hidden />
              <p className="text-ink-2"><span className="mr-2 inline-block w-14 font-mono text-[11px] text-muted">Rewrite</span>
                {p.out[0]}<mark className="rounded bg-ai/12 px-1 text-ai">{p.out[1]}</mark>{p.out[2]}</p>
            </div>
          </div>
        ))}
      </div>
    </Frame>
  );
}

const driftRuns = [
  { mode: "Basic", issue: "Made optional formats required", score: "77%" },
  { mode: "Basic", issue: "Dropped links and an instruction", score: "Not run" },
  { mode: "Basic", issue: "20-minute window became a deadline", score: "Not run" },
  { mode: "Deep", issue: "Changed a qualified claim", score: "99.96%" },
  { mode: "Deep", issue: "Changed what the policy covers", score: "99.74%" },
  { mode: "Deep", issue: "14 days became 14 weeks", score: "Not run" },
  { mode: "Deep", issue: "Changed when to contact the studio", score: "Not run" },
  { mode: "Deep", issue: "Invented a purpose, dropped safeguards", score: "Not run" },
];

function DriftGrid() {
  return (
    <Frame title="8 raw outputs, 8 failed meaning checks" subtitle="Each output, its main problem, and the vendor's own human score where we ran it"
      source={<>Source: our test, Oct 4, 2026. Scores are the vendor detector&apos;s &ldquo;human&rdquo; percentage; most failed outputs weren&apos;t scanned.</>}
      table={{ head: ["Output", "Mode", "Main problem", "Vendor human score"], rows: driftRuns.map((r, i) => [i + 1, r.mode, r.issue, r.score]) }}>
      <ol className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {driftRuns.map((r, i) => (
          <Pop key={i} delay={i * 0.05} className="flex items-start gap-3 rounded-2xl bg-bg-subtle p-3.5 ring-1 ring-line">
            <CircleX className="mt-0.5 size-[18px] shrink-0 text-ai" strokeWidth={1.75} aria-label="Failed" />
            <div className="min-w-0">
              <p className="text-[13.5px] leading-snug font-medium text-ink">{r.issue}</p>
              <p className="mt-1 flex flex-wrap gap-x-3 font-mono text-[11px] text-muted">
                <span>#{i + 1} · {r.mode}</span>
                <span className={cn(r.score.startsWith("99") && "text-ink")}>Score: {r.score}</span>
              </p>
            </div>
          </Pop>
        ))}
      </ol>
    </Frame>
  );
}

/* ----------------------------------------------------------- detectors */

function Meter({ label, sub, ai, verdict }: { label: string; sub: string; ai: number; verdict: string }) {
  return (
    <div className="rounded-2xl bg-bg-subtle p-4 ring-1 ring-line sm:p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-white ring-1 ring-line"><GaugeIcon className="size-4 text-ink-2" strokeWidth={1.75} aria-hidden /></span>
        <div><p className="text-[14px] font-medium text-ink">{label}</p><p className="text-[12px] text-muted">{sub}</p></div>
      </div>
      <p className="mt-4 font-display text-[30px] leading-none font-semibold tracking-tight text-ink tabular-nums">{verdict}</p>
      <div className="relative mt-4 flex h-2 gap-0.5">
        <span className="h-full flex-1 rounded-l-full bg-human" /><span className="h-full flex-1 bg-line-strong" /><span className="h-full flex-1 rounded-r-full bg-ai" />
        <Pop className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2" style={{ left: `${ai}%` }}>
          <span className="block size-4 rounded-full bg-ink ring-[3px] ring-white" />
        </Pop>
      </div>
      <div className="mt-2 flex justify-between font-mono text-[10.5px] text-muted"><span>Human</span><span>AI</span></div>
    </div>
  );
}

function DetectorDisagreement() {
  return (
    <Frame title="One 197-word sample, two detectors" subtitle="Same text, same day: October 4, 2026"
      source={<>Source: our test. Detector A&apos;s scale is inferred from its website; neither tool is named because one sample says nothing about either tool&apos;s accuracy.</>}
      table={{ head: ["Detector", "Reported", "Read as"], rows: [["A: paid detection API", "score 88.02", "about 88% AI"], ["B: free public website", "0% AI, 100% human", "0% AI"]] }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Meter label="Detector A" sub="Paid detection API" ai={88} verdict="≈ 88% AI" />
        <Meter label="Detector B" sub="Free public website" ai={0} verdict="0% AI" />
      </div>
    </Frame>
  );
}

const minimums = [
  { name: "Pangram minimum", words: 50, note: "50 words" },
  { name: "Copyleaks minimum", words: 60, note: "350 characters, about 60 words" },
  { name: "Watermark paper's test length", words: 150, note: "200 tokens, about 150 words" },
  { name: "Our two-detector sample", words: 197, note: "197 words", ours: true },
  { name: "Turnitin minimum", words: 300, note: "300 words of prose" },
];

function DetectorMinimums() {
  return (
    <Frame title="How much text detectors ask for" subtitle="Published minimum or test length, in words (approximate where the source counts characters or tokens)"
      source={<>Sources: Pangram 3.2 model card; Copyleaks Help Center; Kirchenbauer et al. 2023; Turnitin AI Writing Report guide. Read Oct 4, 2026.</>}
      table={{ head: ["Tool or test", "Length"], rows: minimums.map((m) => [m.name, m.note]) }}>
      <div className="space-y-4">
        {minimums.map((m, i) => (
          <BarGroup key={m.name} max={320} fmt={(n) => `${n}`} delay={i * 0.06}
            label={<span className="flex flex-wrap items-baseline gap-x-2">{m.name}<span className="text-[12px] font-normal text-muted">{m.note}</span></span>}
            bars={[{ value: m.words, cls: m.ours ? "bg-mixed" : "bg-accent", name: m.name }]} />
        ))}
      </div>
    </Frame>
  );
}

/* -------------------------------------------------------------- google */

const timeline = [
  { date: "Feb 8, 2023", title: "AI content guidance", body: "Quality is rewarded “however it is produced”." },
  { date: "Mar 5, 2024", title: "Scaled content abuse", body: "New spam policy covers automation, people, or both." },
  { date: "Sep 11, 2025", title: "Rater guidelines", body: "Lowest rating for low-effort AI or scaled content." },
  { date: "May 15, 2026", title: "AI features guide", body: "Don't recycle what a model could easily produce." },
  { date: "Aug 28, 2026", title: "Spam policies updated", body: "Scaled abuse: “no matter how it's created”." },
  { date: "Oct 1, 2026", title: "Helpful content updated", body: "Who, How and Why questions, including AI use." },
];

function GoogleTimeline() {
  return (
    <Frame title="Google's position, document by document" subtitle="Publication or last-updated dates of the pages quoted in this guide"
      source={<>Source: Google Search Central and the Search Quality Rater Guidelines, read Oct 4, 2026.</>}>
      <ol className="relative grid gap-5 border-l border-line pl-6 lg:grid-cols-3 lg:gap-x-6 lg:gap-y-7 lg:border-l-0 lg:pl-0">
        {timeline.map((t, i) => (
          <li key={t.date} className="relative lg:border-t lg:border-line lg:pt-4">
            <Pop delay={i * 0.06} className="absolute top-1.5 -left-[29.5px] size-[11px] rounded-full bg-accent ring-[3px] ring-white lg:-top-[6px] lg:left-0" ><span /></Pop>
            <p className="font-mono text-[11.5px] text-accent-ink">{t.date}</p>
            <p className="mt-1 text-[14px] font-medium text-ink">{t.title}</p>
            <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{t.body}</p>
          </li>
        ))}
      </ol>
    </Frame>
  );
}

/* ---------------------------------------------------------- comparison */

// NaturalWrite prices as displayed on naturalwrite.com/pricing and /api to a US visitor, Oct 4, 2026.
const nwWebAnnualMonthly = { basic: 4.99, pro: 9.99, ultra: 19.99, unlimited: 39.99 } as Record<string, number>;
const nwApiMonthly = { "api-basic": 99, "api-pro": 199, "api-ultra": 399 } as Record<string, number>;

function ComparePrices() {
  const us = { name: brand.name, swatch: "bg-accent" };
  const nw = { name: "NaturalWrite", swatch: "bg-mixed" };
  const web = appPlans.map((p) => ({ name: p.name, ours: Math.round(price(p, "annual") * 100) / 100, theirs: nwWebAnnualMonthly[p.id] }));
  const api = apiPlans.map((p) => ({ name: p.name, ours: p.monthly, theirs: nwApiMonthly[p.id] }));
  const webMax = Math.max(...web.flatMap((r) => [r.ours, r.theirs]));
  const apiMax = Math.max(...api.flatMap((r) => [r.ours, r.theirs]));
  return (
    <Frame title="Who's cheaper depends on the product" subtitle="Effective monthly price in US dollars"
      legend={[us, nw]}
      source={<>Sources: naturalwrite.com/pricing and /api, read Oct 4, 2026; {brand.name} pricing page.</>}
      table={{ head: ["Plan", brand.name, "NaturalWrite"], rows: [...web.map((r) => [`${r.name} (web, yearly)`, money(r.ours), money(r.theirs)]), ...api.map((r) => [`${r.name} (monthly)`, money(r.ours), money(r.theirs)])] }}>
      <div className="grid gap-8 md:grid-cols-2 md:gap-10">
        <div>
          <p className="mb-4 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">Web app, billed yearly</p>
          <div className="space-y-4">
            {web.map((r, i) => (
              <BarGroup key={r.name} label={r.name} max={webMax} fmt={money} delay={i * 0.05}
                bars={[{ value: r.ours, cls: "bg-accent", name: brand.name }, { value: r.theirs, cls: "bg-mixed", name: "NaturalWrite" }]} />
            ))}
          </div>
        </div>
        <div>
          <p className="mb-4 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">API, billed monthly</p>
          <div className="space-y-4">
            {api.map((r, i) => (
              <BarGroup key={r.name} label={r.name} max={apiMax} fmt={money} delay={i * 0.05}
                bars={[{ value: r.ours, cls: "bg-accent", name: brand.name }, { value: r.theirs, cls: "bg-mixed", name: "NaturalWrite" }]} />
            ))}
          </div>
        </div>
      </div>
    </Frame>
  );
}

export const figures: Record<string, () => React.ReactNode> = {
  "readers-tells": ReadersTells,
  "sameness-doshi": SamenessDoshi,
  "drift-examples": DriftExamples,
  "drift-grid": DriftGrid,
  "detector-disagreement": DetectorDisagreement,
  "detector-minimums": DetectorMinimums,
  "google-timeline": GoogleTimeline,
  "compare-prices": ComparePrices,
};
