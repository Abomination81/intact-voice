"use client";
import { brand } from "@/lib/brand";
import { motion } from "motion/react";
import { useStartNowConsentRequired } from "@/lib/geo";
import { useEffect, useState } from "react";
import { ArrowUpRight, Check, CreditCard, Gauge, Info, LoaderCircle, Receipt, Sparkles, Zap } from "lucide-react";
import { apiPlans, nextPlan, overage, price, saved, upgradeBreakEven, usd, words, yearly, type Billing, type Plan } from "@/lib/plans";
import { billingChoice, paidPlan } from "@/lib/auth-flow";
import { clearCheckoutReturn, markCheckoutReturn, purchaseActivated, purchaseValue, readCheckoutReturn } from "@/lib/analytics-events";
import { toApiError, type BillingStatus } from "@/lib/client";
import { trackEvent } from "@/lib/consent";
import { cn } from "@/lib/cn";
import { Meter } from "@/components/charts/Charts";
import { useDash } from "./context";
import { PLAN_LABEL, dateLabel, fmt } from "./data";
import { AnimatedNumber, Btn, Card, CardHeader, EASE, Empty, ErrorNote, Modal, PageHeader, Pill, Segmented, Skeleton, Switch } from "./ui";

const NOT_LIVE = "Billing is not live yet";
/** Required before checkout (EU/UK consumers waive the 14-day withdrawal right for a service that starts now). */
const START_NOW = "Access starts immediately. By paying you ask us to start now and acknowledge you lose the 14-day right of withdrawal.";
const renewal = (b: Billing) => {
  const d = new Date();
  if (b === "annual") d.setFullYear(d.getFullYear() + 1); else d.setMonth(d.getMonth() + 1);
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
};
const WORD = (n: number) => `${fmt.int(n)} words`;

function NotLiveNote({ className, picked }: { className?: string; picked?: { plan: Plan; billing: Billing } | null }) {
  return (
    <p className={cn("flex items-start gap-2 rounded-xl bg-[#fff8eb] px-3 py-2 text-[12.5px] leading-relaxed text-[#7a4f00] ring-1 ring-inset ring-mixed/20", className)}>
      <Info className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} />
      <span>
        <b className="font-semibold">{NOT_LIVE}.</b>{" "}
        {picked ? <>You picked {picked.plan.name}, billed {picked.billing === "annual" ? "annually" : "monthly"}. Checkout opens here as soon as payments are connected; nothing has been charged. </> : null}
        Plans, pay as you go and invoices open once billing is connected. Test keys work now.
      </span>
    </p>
  );
}

export function BillingView() {
  const { api, toast, workspace, workspaceError, refreshWorkspace, setWorkspace } = useDash();
  const [billing, setBilling] = useState<BillingStatus | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  // Arrived from the pricing page (signup → dashboard) while checkout couldn't open: remember the choice.
  // (The dashboard renders only in the browser, so reading the URL here is hydration-safe.)
  const [picked] = useState<{ plan: Plan; billing: Billing } | null>(() => {
    const q = new URLSearchParams(window.location.search);
    const plan = apiPlans.find((p) => p.id === paidPlan(q.get("plan")));
    return plan ? { plan, billing: billingChoice(q.get("billing")) } : null;
  });
  const [period, setPeriod] = useState<Billing>(picked?.billing ?? "annual");
  // A plan picked on the pricing page opens straight into its confirmation (with the required consent).
  const [planModal, setPlanModal] = useState<{ plan: Plan; billing: Billing } | null>(picked);
  const [billingLoaded, setBillingLoaded] = useState(false);
  const [consent, setConsent] = useState(false);
  const consentRequired = useStartNowConsentRequired(); // EU/EEA/UK (or unknown) visitors only

  const openPlan = (m: { plan: Plan; billing: Billing } | null) => { setConsent(false); setPlanModal(m); };
  useEffect(() => {
    api.billing().then(setBilling).catch(() => setBilling(null)).finally(() => setBillingLoaded(true));
    const q = new URLSearchParams(window.location.search);
    let timer: ReturnType<typeof setInterval> | undefined;
    if (q.get("checkout") === "success") {
      toast("Payment received", { desc: "Your plan and words update as soon as the payment is confirmed, usually within seconds." });
      // Remember this return so `purchase` is counted once when the plan shows as active (workspace effect below).
      markCheckoutReturn({ product: "api", plan: workspace?.plan ?? null, billing: workspace?.billing ?? null });
      // The webhook may land a few seconds after the redirect: refresh until the plan shows as active (up to ~30 s).
      let tries = 0;
      timer = setInterval(() => { tries += 1; void refreshWorkspace(); if (tries >= 10) clearInterval(timer); }, 3000);
    }
    if (q.get("checkout") === "cancelled") toast("Checkout cancelled", { desc: "Nothing was charged.", tone: "info" });
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Back from checkout and the API plan is now active: count the purchase once. Tags never run in /dashboard, so
  // trackEvent parks it (with consent on file) and ConsentProvider sends it on the next marketing page.
  useEffect(() => {
    if (!workspace) return;
    const marker = readCheckoutReturn("api");
    if (!marker || !purchaseActivated(marker, { plan: workspace.plan, billing: workspace.billing, active: workspace.plan !== "none" })) return;
    clearCheckoutReturn();
    const plan = apiPlans.find((p) => p.id === workspace.plan);
    const per: Billing = workspace.billing ?? "monthly";
    if (plan) trackEvent("purchase", { plan: plan.id, billing: per, value: purchaseValue(price(plan, per), per), currency: "USD" });
  }, [workspace]);
  const live = !!billing?.enabled;
  /** Send the browser to Stripe; billing never handles card details itself. */
  const go = async (start: () => Promise<{ url: string }>) => {
    setRedirecting(true);
    try { window.location.assign((await start()).url); }
    catch (e) { setRedirecting(false); toast("Couldn't open billing", { desc: toApiError(e).message, tone: "warn" }); }
  };

  if (!workspace) {
    return (
      <>
        <PageHeader title="Billing" desc="Your plan, words and pay as you go." />
        {workspaceError ? <ErrorNote error={workspaceError} onRetry={() => void refreshWorkspace()} /> : <Skeleton className="h-[260px] w-full rounded-[20px]" />}
      </>
    );
  }
  const current = apiPlans.find((p) => p.id === workspace.plan) ?? null;
  const currentBilling: Billing = workspace.billing ?? "monthly";
  const b = workspace.balance;
  const used = b.plan_words_total ? b.plan_words_used / b.plan_words_total : 0;
  const subscribed = !!billing?.subscribed;
  const portal = () => (live ? void go(() => api.billingPortal()) : toast(NOT_LIVE, { desc: "The billing portal opens once billing is connected.", tone: "info" }));

  return (
    <>
      <PageHeader title="Billing" desc="Your plan, words and pay as you go."
        actions={<Btn disabled={redirecting} onClick={portal}>Customer portal<ArrowUpRight strokeWidth={1.75} /></Btn>} />

      {billing && !live && <NotLiveNote className="mb-4" picked={picked} />}

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="relative overflow-hidden rounded-[20px] bg-night p-6 text-night-ink lg:col-span-2 sm:p-7">
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[12.5px] font-medium text-night-muted">Current plan</p>
              <h2 className="mt-1 font-display text-[34px] font-semibold leading-none tracking-[-0.03em]">{PLAN_LABEL[workspace.plan]}</h2>
              {current ? (
                <p className="mt-2 text-[14px] text-night-muted">
                  <span className="font-medium text-night-ink tabular-nums">{usd(price(current, currentBilling))}</span> / month
                  {currentBilling === "annual" ? <> · billed {usd(yearly(current), false)} yearly</> : " · billed monthly"} · {words(current.words)} words a month
                </p>
              ) : <p className="mt-2 max-w-[440px] text-[14px] text-night-muted">Live requests need a plan; until then they answer 402. Test keys work without one (simulated results, never billed).</p>}
            </div>
            <a href="#plans" className="inline-flex h-9 items-center rounded-full bg-white/10 px-4 text-[13.5px] font-medium ring-1 ring-inset ring-white/10 transition-colors hover:bg-white/15">{current ? "Compare plans" : "Choose a plan"}</a>
          </div>
          <div className="relative mt-7">
            <div className="flex items-baseline justify-between text-[13px]">
              <span className="text-night-muted">Words used this month</span>
              <span className="tabular-nums"><span className="font-semibold">{fmt.compact(b.plan_words_used)}</span><span className="text-night-muted"> / {fmt.compact(b.plan_words_total)}</span></span>
            </div>
            <div className="relative mt-2.5 h-2.5 overflow-hidden rounded-full bg-white/10">
              <motion.div className="absolute inset-y-0 left-0 rounded-full bg-white" initial={{ width: 0 }} animate={{ width: `${Math.min(1, used) * 100}%` }} transition={{ duration: 1.2, ease: EASE }} />
            </div>
            <div className="mt-2 flex flex-wrap justify-between gap-2 text-[12px] text-night-muted tabular-nums">
              <span>{fmt.compact(b.plan_words)} left{current ? <> · resets to {fmt.compact(b.plan_words_total)} on {dateLabel(workspace.plan_renews)}</> : null}</span>
              <span>{workspace.overage.enabled ? `Pay as you go on · cap ${usd(workspace.overage.cap_usd, false)}` : "Pay as you go off · 402 at the limit"}</span>
            </div>
          </div>
          <dl className="relative mt-7 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-white/[.06] sm:grid-cols-4">
            {[["Words / month", fmt.compact(b.plan_words_total)], ["Rate limit", `${workspace.limits.rpm} req/min`], ["Voices", workspace.limits.voices >= 1e6 ? "Unlimited" : String(workspace.limits.voices)], ["Deep strength", workspace.limits.deep ? "Included" : "Pro and Ultra"]].map(([k, v]) => (
              <div key={k} className="bg-night-2/80 p-3.5">
                <dt className="text-[11.5px] text-night-muted">{k}</dt>
                <dd className="mt-0.5 text-[14px] font-medium tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <OverageCard billing={billing} onSaved={setWorkspace} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader icon={CreditCard} title="Payment method" desc="Managed by our payment processor" />
          <div className="px-5 pb-5 pt-4 sm:px-6">
            <div className="grid aspect-[1.7] w-full max-w-[280px] place-items-center rounded-2xl border border-dashed border-line-strong bg-bg-subtle/60 p-4 text-center">
              <div>
                <CreditCard className="mx-auto size-6 text-muted" strokeWidth={1.5} />
                <p className="mt-2 text-[13px] font-medium text-ink-2">{live && subscribed ? "Payment details in the billing portal" : "No payment method"}</p>
                <p className="mt-0.5 text-[12px] text-muted">{!live ? NOT_LIVE : subscribed ? "Open the customer portal to manage your card." : "Added when you subscribe."}</p>
              </div>
            </div>
            <Btn size="sm" className="mt-3" disabled={!live || !subscribed || redirecting} onClick={() => void go(() => api.billingPortal())}>Manage payment method</Btn>
          </div>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader icon={Receipt} title="Invoices" desc="Your plan, and a separate pay-as-you-go invoice after any month you used it" />
          <Empty icon={Receipt} title={live && subscribed ? "Invoices in the billing portal" : "No invoices yet"} desc={live && subscribed ? "Open the customer portal to download invoices and receipts." : "Invoices appear after your first payment."} />
        </Card>
      </div>

      <section id="plans" className="mt-10 scroll-mt-24">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-[20px] font-semibold tracking-[-0.02em]">API plans</h2>
            <p className="mt-0.5 text-[13px] text-muted">Rewrite: 1 word per word · Detect: 1 word per 5 scanned · Annual plans also reset monthly</p>
          </div>
          <Segmented size="sm" label="Billing period" value={period} onChange={setPeriod} options={[{ value: "annual", label: "Annual · 2 months free" }, { value: "monthly", label: "Monthly" }]} />
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {apiPlans.map((p) => {
            const isCurrent = p.id === workspace.plan && period === currentBilling;
            const samePlan = p.id === workspace.plan;
            const isPicked = picked?.plan.id === p.id;
            const rank = (id: string) => apiPlans.findIndex((x) => x.id === id);
            const label = isCurrent ? "Current plan" : samePlan ? `Switch to ${period}` : !current ? `Choose ${p.name}` : rank(p.id) > rank(current.id) ? "Upgrade" : "Downgrade";
            return (
              <motion.div key={p.id} whileHover={{ y: -3 }} transition={{ duration: 0.25, ease: EASE }}
                className={cn("relative flex flex-col rounded-[20px] bg-white p-5 shadow-[var(--shadow-card)]", isCurrent ? "ring-2 ring-accent" : isPicked ? "ring-2 ring-violet" : "hairline")}>
                <div className="flex items-center justify-between">
                  <p className="text-[15px] font-semibold text-ink">{p.name}</p>
                  {isCurrent ? <Pill tone="accent">Current</Pill> : isPicked ? <Pill tone="violet">Your pick</Pill> : p.highlight === "recommended" ? <Pill tone="violet"><Sparkles className="size-3" />Popular</Pill> : null}
                </div>
                <p className="mt-3 flex items-baseline gap-2 font-display text-[30px] font-semibold leading-none tracking-[-0.03em] tabular-nums">
                  {period === "annual" && <s className="text-[16px] font-normal tracking-normal text-muted">{usd(p.monthly, false)}</s>}
                  <AnimatedNumber value={price(p, period)} format={(v) => usd(v)} /><span className="text-[13px] font-normal tracking-normal text-muted">/mo</span>
                </p>
                <p className="mt-1 text-[12px] text-muted">{period === "annual" ? `Billed ${usd(yearly(p), false)} yearly · save ${usd(saved(p), false)}` : "Billed monthly"}</p>
                <p className="mt-2 text-[12.5px] text-muted">{p.tagline}</p>
                <ul className="mb-5 mt-4 space-y-2">
                  <li className="flex items-center gap-2 text-[13px] text-ink-2"><Check className="size-3.5 text-human" strokeWidth={2.5} />{words(p.words)} words / month</li>
                  {p.kpis.slice(1).map((k) => <li key={k.label} className="flex items-center gap-2 text-[13px] text-ink-2"><Check className="size-3.5 shrink-0 text-human" strokeWidth={2.5} />{k.label}: {k.value}</li>)}
                  {p.features.slice(0, 3).map((f) => <li key={f} className="flex items-center gap-2 text-[13px] text-ink-2"><Check className="size-3.5 shrink-0 text-human" strokeWidth={2.5} />{f}</li>)}
                </ul>
                <Btn variant={isCurrent ? "secondary" : "primary"} disabled={isCurrent} className="mt-auto w-full" onClick={() => openPlan({ plan: p, billing: period })}>{label}</Btn>
              </motion.div>
            );
          })}
        </div>
        <p className="mt-4 text-[12.5px] text-muted">Need more than 1M words a month? Email <a href={`mailto:${brand.supportEmail}`} className="text-accent hover:underline">{brand.supportEmail}</a>.</p>
      </section>

      <p className="mt-8 text-center text-[11.5px] text-muted">{live ? "Payments are handled by our payment processor; card details never reach our servers." : "Billing isn't connected yet."} Prices exclude tax. Words and limits on this page are live from your workspace.</p>

      {planModal && billingLoaded && (() => {
        const { plan, billing: per } = planModal;
        const offered = !!billing?.plans_available.some((o) => o.plan === plan.id && o.billing === per);
        const canBuy = live && !subscribed && offered;
        const viaPortal = live && subscribed;
        return (
          <Modal open onClose={() => openPlan(null)} size="sm" title={canBuy || viaPortal ? `${plan.name}, billed ${per === "annual" ? "annually" : "monthly"}` : NOT_LIVE}
            icon={<span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#fff6e5] text-[#9a6200]"><Info className="size-5" strokeWidth={1.75} /></span>}
            desc={viaPortal ? <>Plan and billing changes for your subscription are made in the billing portal, which shows the amount before you confirm. An upgrade adds the extra words right away.</>
              : canBuy ? <>
                  <span className="block">You’ll go to secure checkout to pay <b className="font-semibold text-ink">{per === "annual" ? `${usd(yearly(plan), false)} per year` : `${usd(plan.monthly, false)} per month`}</b> (plus any tax). Renews automatically on {renewal(per)}. Cancel anytime in Billing.</span>
                  {consentRequired && <label className="mt-3 flex items-start gap-2.5 rounded-xl bg-bg-subtle/80 p-3 text-[12.5px] leading-relaxed text-ink-2">
                    <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]" />
                    <span>{START_NOW}</span>
                  </label>}
                </>
              : live ? <>{plan.name} ({per}) isn’t set up for checkout yet. Nothing has changed.</>
              : <>Checkout for {plan.name} opens once billing is connected. You’re on {PLAN_LABEL[workspace.plan]} and nothing has changed or been charged.</>}
            footer={<>
              <Btn onClick={() => openPlan(null)}>{canBuy || viaPortal ? "Cancel" : "OK"}</Btn>
              {viaPortal ? <Btn variant="primary" disabled={redirecting} onClick={() => void go(() => api.billingPortal())}>Open portal</Btn>
                : canBuy ? <Btn variant="primary" disabled={redirecting || (consentRequired && !consent)} title={consentRequired && !consent ? "Tick the box to continue" : undefined} onClick={() => { trackEvent("checkout_started", { plan: plan.id, billing: per, value: purchaseValue(price(plan, per), per), currency: "USD" }); void go(() => api.checkout({ kind: "plan", plan: plan.id as "api-basic" | "api-pro" | "api-ultra", billing: per })); }}>{redirecting ? <LoaderCircle className="animate-spin" /> : null}Continue to secure checkout</Btn> : null}
            </>} />
        );
      })()}
    </>
  );
}

/** Pay as you go: opt in (off by default), pick a monthly cap, see this period's accrued charges. */
function OverageCard({ billing, onSaved }: { billing: BillingStatus | null; onSaved: (w: NonNullable<ReturnType<typeof useDash>["workspace"]>) => void }) {
  const { api, toast, workspace } = useDash();
  const [saving, setSaving] = useState(false);
  if (!workspace) return null;
  const o = workspace.overage;
  const plan = apiPlans.find((p) => p.id === workspace.plan) ?? null;
  const caps = billing?.overage.cap_options_usd ?? [...overage.api.capOptions];
  const canEnable = !!plan && !!billing?.enabled && !!billing?.subscribed;
  const why = !billing?.enabled ? `${NOT_LIVE}.` : !plan ? "Needs a paid plan." : !billing.subscribed ? "Needs an active subscription." : null;
  const save = async (patch: { enabled?: boolean; cap_usd?: number }, ok: string) => {
    setSaving(true);
    try { onSaved(await api.setOverage(patch as never)); toast(ok); }
    catch (e) { toast("Couldn't save", { desc: toApiError(e).message, tone: "warn" }); }
    finally { setSaving(false); }
  };
  const next = plan ? nextPlan(plan) : null;
  const breakEven = plan ? upgradeBreakEven(plan, workspace.billing ?? "monthly") : null;
  return (
    <Card className="flex flex-col">
      <CardHeader icon={Zap} title="Pay as you go" desc={`${usd(o.rate_per_1k)} per 1,000 words past your plan, per started 1,000, per request. Billed monthly in arrears.`}
        action={<span className={cn("inline-flex items-center gap-2", !canEnable && !o.enabled && "opacity-50")}>{saving && <LoaderCircle className="size-4 animate-spin text-muted" />}
          <Switch label="Pay as you go" checked={o.enabled} onChange={(v) => { if (!v || canEnable) void save({ enabled: v, cap_usd: o.cap_usd }, v ? "Pay as you go on" : "Pay as you go off"); else toast("Can't turn on pay as you go", { desc: why ?? undefined, tone: "info" }); }} /></span>} />
      <div className="space-y-4 px-5 pb-5 pt-4 sm:px-6">
        <div>
          <p className="mb-1.5 text-[12.5px] font-medium text-ink-2">Monthly spend cap</p>
          <Segmented size="sm" label="Monthly spend cap" value={String(o.cap_usd)} onChange={(v) => void save({ cap_usd: Number(v) }, `Cap set to ${usd(Number(v), false)}`)}
            options={caps.map((c) => ({ value: String(c), label: usd(c, false) }))} />
        </div>
        <div className="rounded-2xl bg-bg-subtle/70 p-3.5">
          <div className="flex items-baseline justify-between text-[13px]">
            <span className="text-muted">This month</span>
            <span className="tabular-nums"><b className="font-semibold text-ink"><AnimatedNumber value={o.accrued_usd} format={(v) => usd(v)} /></b><span className="text-muted"> / {usd(o.cap_usd, false)}</span></span>
          </div>
          <Meter value={o.cap_usd ? Math.min(1, o.accrued_usd / o.cap_usd) : 0} className="mt-2" color={o.accrued_usd / o.cap_usd > 0.8 ? "var(--mixed)" : "var(--accent)"} />
          <p className="mt-2 text-[12px] text-muted tabular-nums">{WORD(o.words_over)} over the plan this period</p>
        </div>
        <p className="flex items-start gap-2 text-[12px] leading-relaxed text-muted"><Gauge className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
          <span>{o.enabled ? "When the next request would pass the cap, it gets 402 and nothing is processed." : "Off: when your words run out, requests get 402 insufficient_words and nothing is processed."}
            {next && breakEven ? <> Past about {fmt.compact(breakEven)} extra words a month, {next.name} costs less than pay as you go.</> : null}</span>
        </p>
        {!canEnable && why && <p className="text-[12px] text-[#7a4f00]">{why}</p>}
      </div>
    </Card>
  );
}
