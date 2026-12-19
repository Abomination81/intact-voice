"use client";
/** Small shared pieces for the web app: words meter, score chips, the limit banner and the honest empty states. */
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight, CloudOff, Coins, FlaskConical, Gauge, Sparkles, TriangleAlert } from "lucide-react";
import { brand } from "@/lib/brand";
import { dataPolicy } from "@/lib/policy";
import { price, usd } from "@/lib/plans";
import { cn } from "@/lib/cn";
import { AnimatedNumber, EASE, ErrorNote, Skeleton } from "@/components/dashboard/ui";
import { useApp } from "./context";
import { useAllowance } from "./allowance";
import { openLimitModal } from "./LimitModal";

export const fmtInt = (v: number) => Math.round(v).toLocaleString("en-US");

/** What happens to text in the web app. Matches the engine: input deleted when the job ends, result handed over once. */
export const WEB_APP_DATA = `Your text is used to run the job and deleted when it finishes. The result is handed to this page once and then deleted from our servers (anything not collected is deleted after ${dataPolicy.jobResultTtlMinutes} minutes). Nothing you paste is saved, so copy your rewrite before you leave.`;

const meterColor = (ratio: number) => (ratio > 0.9 ? "var(--ai)" : ratio > 0.8 ? "var(--mixed)" : "var(--accent)");

/** Words-left meter for the sidebar and headers. Shows no number until the account has loaded. */
export function WordsMeter({ compact = false, onNavigate, className }: { compact?: boolean; onNavigate?: () => void; className?: string }) {
  const { conn } = useApp();
  const a = useAllowance();
  if (!a) {
    return (
      <div className={className} role="group" aria-label="Words this month">
        <p className="text-[12px] font-medium text-muted">Words this month</p>
        {conn === "loading" ? <Skeleton className="mt-1.5 h-5 w-24" />
          : <p className="mt-1 text-[12.5px] leading-snug text-muted">{conn === "offline" ? "Shown here once the service is live." : "Couldn't load your words."}</p>}
      </div>
    );
  }
  if (!a.hasPlan) {
    return (
      <div className={className} role="group" aria-label="Words this month">
        <p className="text-[12px] font-medium text-muted">{a.onTrial ? `Free try: ${fmtInt(a.trialLeft)} words` : "No web app plan"}</p>
        <Link href="/app/billing#plans" onClick={onNavigate} className="mt-1 inline-flex items-center gap-1 text-[13px] font-medium text-accent hover:text-accent-ink">Choose a plan<ArrowRight className="size-3.5" /></Link>
      </div>
    );
  }
  const over = a.overWords > 0;
  return (
    <div className={className} role="group" aria-label="Words this month">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[12px] font-medium text-muted">{a.unlimited ? "Words this month" : over ? "Pay as you go this month" : "Words left this month"}</p>
        {!compact && <p className="text-[11.5px] text-muted tabular-nums">Resets {a.resets}</p>}
      </div>
      <p className={cn("mt-0.5 font-display font-semibold tracking-[-0.02em] text-ink", compact ? "text-[20px]" : "text-[24px]")}>
        {a.unlimited ? <>Unlimited<span className="ml-1 text-[12px] font-normal tracking-normal text-muted tabular-nums">· {fmtInt(a.used)} used</span></>
          : over ? <>{fmtInt(a.overWords)}<span className="ml-1 text-[12px] font-normal tracking-normal text-muted tabular-nums">over · {usd(a.accrued)}</span></>
          : <><AnimatedNumber value={a.left} format={fmtInt} /><span className="ml-1 text-[12px] font-normal tracking-normal text-muted tabular-nums">/ {fmtInt(a.total)}</span></>}
      </p>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-black/[.06]" aria-hidden>
        <motion.div className="h-full rounded-full" initial={{ width: 0 }} animate={{ width: `${Math.min(100, a.ratio * 100)}%`, backgroundColor: over || a.fairUseOver ? "var(--mixed)" : a.unlimited ? "var(--accent)" : meterColor(a.ratio) }} transition={{ duration: 0.9, ease: EASE }} />
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 text-[11.5px] text-muted tabular-nums">
        <span>{a.unlimited ? `fair use ${fmtInt(a.account.fair_use?.words ?? 0)}` : `${fmtInt(a.used)} used`}{compact ? ` · resets ${a.resets}` : ""}</span>
        <Link href="/app/usage" onClick={onNavigate} className="font-medium text-accent hover:text-accent-ink">Usage</Link>
      </div>
    </div>
  );
}

export function scoreTone(v: number) {
  return v < 0.35 ? "bg-[#E3F3EC] text-[#0A7A50]" : v < 0.65 ? "bg-[#FEF4E2] text-[#92560A]" : "bg-[#FCEDE5] text-[#B03A0B]";
}

export function ScoreChip({ value, className }: { value: number; className?: string }) {
  return <span className={cn("inline-flex h-6 items-center rounded-full px-2 text-[12px] font-medium tabular-nums", scoreTone(value), className)}>{Math.round(value * 100)}%</span>;
}

/** The service can't be reached: say so plainly, show no numbers. */
export function ServiceNotLive({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <div role="status" className={cn("flex gap-3 rounded-[20px] bg-[#f5f6fa] p-4 ring-1 ring-inset ring-black/[.06] sm:p-5", className)}>
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-ink-2 shadow-[var(--shadow-card)]"><CloudOff className="size-4" strokeWidth={1.75} /></span>
      <div className="min-w-0">
        <p className="text-[14.5px] font-semibold text-ink">The {brand.name} service isn&apos;t live yet</p>
        <p className="mt-0.5 max-w-[720px] text-[13px] leading-relaxed text-muted">
          {compact ? "Rewrites, checks and your numbers appear here as soon as it launches."
            : <>The website is up, but the rewriting service hasn&apos;t launched, so this page can&apos;t run rewrites or show your plan and words yet. Nothing has been charged. Everything here switches on by itself once the service is live; questions to <a href={`mailto:${brand.supportEmail}`} className="font-medium text-accent hover:underline">{brand.supportEmail}</a>.</>}
        </p>
      </div>
    </div>
  );
}

/** The account couldn't load for another reason (or the service is down): a retryable error, or the not-live state. */
export function AccountState({ className }: { className?: string }) {
  const { conn, accountError, refreshAccount } = useApp();
  if (conn === "offline") return <ServiceNotLive className={className} />;
  if (conn === "error" && accountError) return <ErrorNote className={className} error={accountError} onRetry={() => void refreshAccount()} title="Couldn't load your web app account" />;
  return null;
}

/** Development sandbox (engine test mode): simulated results, never billed. */
export function SandboxBanner() {
  const { sandbox } = useApp();
  if (!sandbox) return null;
  return (
    <div className="flex items-center justify-center gap-2 bg-[#fff6e5] px-4 py-1.5 text-[12.5px] font-medium text-[#9a6200]">
      <FlaskConical className="size-3.5" strokeWidth={2} />
      <span>Development sandbox: runs use the engine&apos;s test mode (simulated scores, never billed).</span>
      <a href="?sandbox=0" className="underline-offset-2 hover:underline">Exit</a>
    </div>
  );
}

/** No web app plan yet: what a plan gives, and where to choose one. Hidden during the free try (the editor's own banner). */
export function NoPlanBanner({ className }: { className?: string }) {
  const a = useAllowance();
  if (!a || a.hasPlan || a.onTrial) return null;
  const status = a.trial?.status;
  const title = status === "needs_oauth" ? "Free try needs Google or Microsoft sign-in"
    : status === "used" ? "You've used your free rewrite" : "Choose a web app plan to start rewriting";
  const body = status === "needs_oauth"
    ? <>Add Google or Microsoft in <Link href="/app/settings" className="underline underline-offset-2">Settings</Link> to rewrite your first {fmtInt(a.trial?.words ?? 0)} words free, or choose a plan. Plans start at 5,000 words a month.</>
    : "Plans start at 5,000 words a month. Every rewrite is fact-checked, and checking a draft for AI signals uses 1 word per 5 it scans.";
  return (
    <div className={cn("relative overflow-hidden rounded-[20px] bg-night p-5 text-white sm:p-6", className)}>
      <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15"><Sparkles className="size-4 text-[#9DB0FF]" strokeWidth={1.75} /></span>
          <div>
            <p className="text-[15px] font-semibold">{title}</p>
            <p className="mt-0.5 max-w-[640px] text-[13px] leading-relaxed text-white/75">{body}</p>
          </div>
        </div>
        <Link href="/app/billing#plans" className="inline-flex h-9 shrink-0 items-center gap-1.5 self-start rounded-full bg-white px-4 text-[13.5px] font-medium text-ink transition-colors hover:bg-white/90 lg:self-auto">See plans<ArrowRight className="size-4" strokeWidth={1.75} /></Link>
      </div>
    </div>
  );
}

/**
 * The limit banner. Above 80% it offers both ways to keep going; at 100% it says runs are paused; with pay as you go
 * on it shows what has accrued against the cap; on Unlimited it explains fair use. Buttons open the page's LimitModalHost.
 */
export function UpgradePrompt({ className }: { className?: string }) {
  const a = useAllowance();
  if (!a || !a.hasPlan) return null;
  if (a.unlimited) {
    if (!a.fairUseOver) return null;
    return (
      <div className={cn("flex gap-3 rounded-[20px] bg-[#fff8eb] p-4 ring-1 ring-inset ring-mixed/25 sm:p-5", className)}>
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-[#92560A]" strokeWidth={1.75} />
        <p className="text-[13px] leading-relaxed text-[#7a4f00]">
          <b className="font-semibold">{a.paused ? "Paused until " + a.resetsLong : "Past this month's fair-use level"}.</b>{" "}
          {a.paused ? <>You&apos;ve used {fmtInt(a.used)} words this month. Rewrites pause until your words reset; write to <a href={`mailto:${brand.supportEmail}`} className="underline">{brand.supportEmail}</a> if you need more now.</>
            : <>Past {fmtInt(a.account.fair_use?.words ?? 0)} words in a month, rewrites keep going at the lowest queue priority, so they may take longer. Nothing extra is charged.</>}
        </p>
      </div>
    );
  }
  if (a.ratio <= 0.8 && a.overWords === 0) return null;
  const blocked = (a.reached && !a.enabled) || a.capReached;
  const next = a.next;
  let title: string, body: React.ReactNode;
  if (a.capReached) {
    title = `You've reached your ${usd(a.cap, false)} pay-as-you-go cap`;
    body = <>Rewrites and checks are paused until {a.resetsLong}. Raise the cap, upgrade, or wait for your words to reset.</>;
  } else if (blocked) {
    title = "You've used this month's words";
    body = <>Rewrites and checks are paused until {a.resetsLong}. {next ? <>Upgrade to {next.name}, or pay {usd(a.rate)} per 1,000 words for the rest of the month.</> : <>Pay {usd(a.rate)} per 1,000 words for the rest of the month, or wait.</>}</>;
  } else if (a.reached || a.overWords > 0) {
    title = "Pay as you go is on";
    body = <>{fmtInt(a.overWords)} words past your allowance so far: {usd(a.accrued)} of your {usd(a.cap, false)} cap, billed after the month closes.</>;
  } else {
    title = `You've used ${Math.round(a.ratio * 100)}% of this month's words`;
    body = a.enabled
      ? <>{fmtInt(a.left)} left until {a.resets}. After that, pay as you go keeps runs going at {usd(a.rate)} per 1,000 words, up to {usd(a.cap, false)}.</>
      : <>{fmtInt(a.left)} left until {a.resets}. {next ? <>{next.name} gives you {next.words === null ? "unlimited" : fmtInt(next.words)} words a month from {usd(price(next, "annual"))}/mo billed yearly, or pay {usd(a.rate)} per 1,000 words as you go.</> : null}</>;
  }
  const Icon = blocked ? Gauge : a.reached ? Coins : Sparkles;
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE }}
      className={cn("relative overflow-hidden rounded-[20px] p-5 text-white sm:p-6",
        blocked ? "bg-[#4a2a08]" : "bg-night", className)}>
      <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15"><Icon className={cn("size-4", blocked ? "text-[#ffc56b]" : "text-[#9DB0FF]")} strokeWidth={1.75} /></span>
          <div>
            <p className="text-[15px] font-semibold">{title}</p>
            <p className="mt-0.5 max-w-[640px] text-[13px] leading-relaxed text-white/75">{body}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 pl-12 lg:pl-0">
          {next && (
            <button type="button" onClick={() => openLimitModal("upgrade")}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-[13.5px] font-medium text-ink transition-colors hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              Upgrade to {next.name}<ArrowRight className="size-4" strokeWidth={1.75} />
            </button>
          )}
          <button type="button" onClick={() => openLimitModal("payg")}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/10 px-4 text-[13.5px] font-medium text-white ring-1 ring-inset ring-white/20 transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
            <Coins className="size-4" strokeWidth={1.75} />{a.capReached ? "Raise cap" : a.enabled ? "Change cap" : "Turn on pay as you go"}
          </button>
        </div>
      </div>
    </motion.div>
  );
}
