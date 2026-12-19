"use client";
/**
 * The web app's plan and billing, from the real account and GET /app/v1/billing. Checkout always goes through the
 * confirmation (price, renewal date, start-now consent) before Stripe; an existing subscription changes plans in the
 * billing portal, which also holds invoices, the card and cancellation. Card details never reach us.
 */
import { motion } from "motion/react";
import { useStartNowConsentRequired } from "@/lib/geo";
import { useEffect, useState } from "react";
import { ArrowUpRight, Info, LoaderCircle, Receipt } from "lucide-react";
import { appPlanFor, appPlans, checkoutId, fairUseNote, price, usd, yearly, type Billing, type Plan } from "@/lib/plans";
import { billingChoice } from "@/lib/auth-flow";
import { markCheckoutReturn, purchaseValue } from "@/lib/analytics-events";
import { toApiError, type BillingStatus } from "@/lib/client";
import { trackEvent } from "@/lib/consent";
import { useDash } from "@/components/dashboard/context";
import { Btn, Card, CardHeader, EASE, Modal, PageHeader, Segmented, Skeleton } from "@/components/dashboard/ui";
import { useApp } from "./context";
import { useAllowance } from "./allowance";
import { LimitModalHost, openLimitModal } from "./LimitModal";
import { PaygCard } from "./PaygCard";
import { PlanCards } from "./PlanCards";
import { AccountState, fmtInt } from "./parts";

const NOT_LIVE = "Billing is not live yet";
/** Required before checkout (EU/UK consumers waive the 14-day withdrawal right for a service that starts now). */
const START_NOW = "Access starts immediately. By paying you ask us to start now and acknowledge you lose the 14-day right of withdrawal.";
const renewal = (b: Billing) => {
  const d = new Date();
  if (b === "annual") d.setFullYear(d.getFullYear() + 1); else d.setMonth(d.getMonth() + 1);
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
};

export function AppBillingView() {
  const { toast } = useDash();
  const { api, conn, setAccount, refreshAccount } = useApp();
  const a = useAllowance();
  const [billing, setBilling] = useState<BillingStatus | null>(null);
  const [billingFetched, setBillingFetched] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  // Arrived from the pricing page, signup or an upgrade prompt with a plan: open its confirmation.
  // (The app renders only in the browser after sign-in, so reading the URL here is hydration-safe.)
  const [picked] = useState<{ plan: Plan; billing: Billing } | null>(() => {
    const q = new URLSearchParams(window.location.search);
    const plan = appPlanFor(q.get("plan"));
    return plan ? { plan, billing: billingChoice(q.get("billing")) } : null;
  });
  const [cycle, setCycle] = useState<Billing>(picked?.billing ?? a?.account.billing ?? "annual");
  const [planModal, setPlanModal] = useState<{ plan: Plan; billing: Billing } | null>(picked);
  const [consent, setConsent] = useState(false);
  const consentRequired = useStartNowConsentRequired(); // EU/EEA/UK (or unknown) visitors only

  const openPlan = (m: { plan: Plan; billing: Billing } | null) => { setConsent(false); setPlanModal(m); };

  useEffect(() => {
    if (conn !== "ok") return;
    api.billing().then(setBilling).catch(() => setBilling(null)).finally(() => setBillingFetched(true));
  }, [api, conn]);
  /** Billing status is known: fetched, or the service can't be asked. */
  const billingLoaded = billingFetched || conn === "offline" || conn === "error";
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("checkout") === "success") {
      toast("Payment received", { desc: "Your plan and words update as soon as the payment is confirmed, usually within seconds." });
      // The web app shell (Shell.tsx) counts `purchase` once the plan shows as active; this marker is what it looks for.
      markCheckoutReturn({ product: "app", plan: a?.account.plan ?? null, billing: a?.account.billing ?? null });
      setTimeout(() => void refreshAccount(), 3000);
    }
    if (q.get("checkout") === "cancelled") toast("Checkout cancelled", { desc: "Nothing was charged.", tone: "info" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const live = !!billing?.enabled;
  const subscribed = !!billing?.app?.subscribed;
  const go = async (start: () => Promise<{ url: string }>) => {
    setRedirecting(true);
    try { window.location.assign((await start()).url); }
    catch (e) { setRedirecting(false); toast("Couldn't open billing", { desc: toApiError(e).message, tone: "warn" }); }
  };
  const portal = () => (live && subscribed ? void go(() => api.billingPortal()) : toast(live ? "No web app subscription yet" : NOT_LIVE, { desc: live ? "The customer portal opens once you've subscribed." : "The billing portal opens once billing is connected.", tone: "info" }));

  const plan = a?.plan ?? null;
  const unlimited = !!a?.unlimited;
  const notLiveNote = (conn === "offline" || (billingLoaded && !live)) && (
    <p className="mb-4 flex items-start gap-2 rounded-xl bg-[#fff8eb] px-3 py-2 text-[12.5px] leading-relaxed text-[#7a4f00] ring-1 ring-inset ring-mixed/20">
      <Info className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} />
      <span><b className="font-semibold">{NOT_LIVE}.</b>{" "}
        {picked ? <>You picked {picked.plan.name}, billed {picked.billing === "annual" ? "annually" : "monthly"}. Checkout opens here as soon as payments are connected; nothing has been charged. </> : null}
        Plans, pay as you go and invoices open once the service and billing are connected.</span>
    </p>
  );

  return (
    <>
      <PageHeader title="Billing" desc="Your web app plan, pay as you go, invoices and payment method."
        actions={<Btn disabled={redirecting} onClick={portal}>Manage billing<ArrowUpRight strokeWidth={1.75} /></Btn>} />

      <AccountState className="mb-4" />
      {notLiveNote}

      {a ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <section className="relative overflow-hidden rounded-[20px] bg-night p-6 text-night-ink lg:col-span-2 sm:p-7">
            <div className="relative flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-[12.5px] font-medium text-night-muted">Current plan</p>
                <h2 className="mt-1 flex flex-wrap items-center gap-2.5 font-display text-[34px] font-semibold leading-none tracking-[-0.03em]">
                  {plan?.name ?? "No web app plan"}
                  {a.account.billing && <span className="rounded-full bg-white/10 px-2.5 py-1 font-sans text-[12px] font-medium capitalize tracking-normal ring-1 ring-inset ring-white/10">{a.account.billing}</span>}
                  {a.account.status && !["active", "trialing"].includes(a.account.status) && <span className="rounded-full bg-[#ffc56b]/15 px-2.5 py-1 font-sans text-[12px] font-medium tracking-normal text-[#ffc56b]">{a.account.status.replace(/_/g, " ")}</span>}
                </h2>
                {plan ? (
                  <p className="mt-2.5 text-[14px] text-night-muted">
                    <span className="font-medium text-night-ink tabular-nums">{usd(price(plan, a.billing))}</span> / mo
                    {a.billing === "annual" ? <> · billed {usd(yearly(plan))} yearly</> : " · billed monthly"} · words reset <span className="text-night-ink">{a.resetsLong}</span>
                  </p>
                ) : <p className="mt-2 max-w-[460px] text-[14px] text-night-muted">Choose a plan below to start rewriting. Annual billing is 10 months&apos; price for 12.</p>}
              </div>
              <a href="#plans" className="inline-flex h-9 items-center rounded-full bg-white/10 px-4 text-[13.5px] font-medium ring-1 ring-inset ring-white/10 transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white">{plan ? "Change plan" : "Choose a plan"}</a>
            </div>
            {plan && (
              <div className="relative mt-7">
                <div className="flex items-baseline justify-between text-[13px]">
                  <span className="text-night-muted">Words this month</span>
                  <span className="tabular-nums"><span className="font-semibold">{fmtInt(a.used)}</span><span className="text-night-muted">{unlimited ? " words" : ` / ${fmtInt(a.total)}`}</span></span>
                </div>
                <div className="relative mt-2.5 h-2.5 overflow-hidden rounded-full bg-white/10">
                  <motion.div className="absolute inset-y-0 left-0 rounded-full bg-white" initial={{ width: 0 }} animate={{ width: `${Math.min(100, a.ratio * 100)}%` }} transition={{ duration: 1.2, ease: EASE }} />
                </div>
                <p className="mt-2 text-[12px] text-night-muted tabular-nums">{unlimited ? `Unlimited (fair use) · ${fmtInt(a.used)} of the ${fmtInt(a.account.fair_use?.words ?? 0)}-word fair-use level` : <>{Math.round(a.ratio * 100)}% used{a.overWords > 0 && <> · <span className="text-[#ffc56b]">{fmtInt(a.overWords)} words pay as you go</span></>}</>} · resets {a.resetsLong}</p>
              </div>
            )}
            <dl className="relative mt-7 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-white/[.06] sm:grid-cols-4">
              {[["Words", !plan ? "—" : unlimited ? "Unlimited" : `${fmtInt(a.total)} / mo`], ["Voices", a.account.limits.voices >= 1e6 ? "Unlimited" : String(a.account.limits.voices)], ["Deep strength", a.account.limits.deep ? "Included" : "Pro and above"], ["Pay as you go", !plan ? "—" : unlimited ? "Not needed" : a.enabled ? `On · ${usd(a.cap, false)} cap` : "Off"]].map(([k, v]) => (
                <div key={k} className="bg-night-2/80 p-3.5">
                  <dt className="text-[11.5px] text-night-muted">{k}</dt>
                  <dd className="mt-0.5 text-[14px] font-medium tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          <Card className="flex flex-col">
            <CardHeader icon={Receipt} title="Invoices, card and cancellation" desc="In the billing portal" />
            <div className="flex flex-1 flex-col px-5 pb-5 pt-4 sm:px-6">
              <p className="text-[13px] leading-relaxed text-ink-2">{live && subscribed ? "Download invoices and receipts, update your card, switch between monthly and annual, or cancel. Cancelling keeps your plan until the end of the period you've paid for." : !live ? `${NOT_LIVE}. Invoices and payment details appear in the billing portal once you subscribe.` : "Invoices and payment details appear here after your first payment."}</p>
              <p className="mt-2 text-[12px] text-muted">Card details are held by our payment processor, never on our servers. Pay as you go is billed on its own invoice after a month closes.</p>
              <Btn size="sm" className="mt-auto self-start" disabled={!live || !subscribed || redirecting} onClick={() => void go(() => api.billingPortal())}>Open customer portal<ArrowUpRight strokeWidth={1.75} /></Btn>
            </div>
          </Card>
        </div>
      ) : conn === "loading" ? <Skeleton className="h-[260px] w-full rounded-[20px]" /> : null}

      {a && plan && !unlimited && (
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <PaygCard className="lg:col-span-2" enabled={a.enabled} cap={a.cap} capOptions={a.account.overage.cap_options_usd} rate={a.rate} overWords={a.overWords} accrued={a.accrued} capWords={a.capWords}
            resets={a.resets} stopNote="runs pause" breakEven={a.breakEven} upgradeName={a.next?.name} onUpgrade={() => openLimitModal("upgrade")}
            lockedNote={!live ? `${NOT_LIVE}.` : !subscribed ? "Needs an active web app subscription." : null}
            onToggle={async (v) => {
              if (v && (!live || !subscribed)) { toast("Can't turn on pay as you go yet", { desc: !live ? `${NOT_LIVE}.` : "It needs an active web app subscription.", tone: "info" }); return; }
              try { setAccount(await api.setOverage({ enabled: v })); toast(v ? "Pay as you go on" : "Pay as you go off", { desc: v ? `${usd(a.rate)} per 1,000 words past your allowance, up to ${usd(a.cap, false)} a month.` : `Runs will pause at your allowance until ${a.resets}.`, tone: v ? "success" : "info" }); }
              catch (e) { toast("Couldn't save", { desc: toApiError(e).message, tone: "warn" }); }
            }}
            onCap={async (c) => {
              try { setAccount(await api.setOverage({ cap_usd: c as 10 | 20 | 50 | 100 })); toast("Monthly cap updated", { desc: `Pay as you go stops at ${usd(c, false)} (about ${fmtInt(Math.floor(c / a.rate) * 1000)} words).` }); }
              catch (e) { toast("Couldn't save", { desc: toApiError(e).message, tone: "warn" }); }
            }} />
          <Card className="p-5 sm:p-6">
            <p className="text-[14.5px] font-semibold text-ink">How it works</p>
            <ul className="mt-3 space-y-2.5 text-[13px] leading-relaxed text-ink-2">
              <li className="flex gap-2"><span aria-hidden className="text-muted">1.</span>Your {fmtInt(a.total)} monthly words are used first.</li>
              <li className="flex gap-2"><span aria-hidden className="text-muted">2.</span>With pay as you go on, runs keep going at {usd(a.rate)} per started 1,000 words.</li>
              <li className="flex gap-2"><span aria-hidden className="text-muted">3.</span>At your cap, or with it off, runs pause until {a.resets}.</li>
              <li className="flex gap-2"><span aria-hidden className="text-muted">4.</span>Extra words are invoiced after the month closes. Nothing is charged in advance.</li>
            </ul>
            <p className="mt-4 text-[12px] text-muted">Off by default. Unlimited has no pay as you go because there&apos;s no allowance to run past.</p>
          </Card>
        </div>
      )}

      <section id="plans" className="mt-10 scroll-mt-24">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-[20px] font-semibold tracking-[-0.02em]">{plan ? "Change plan" : "Web app plans"}</h2>
            <p className="mt-0.5 text-[13px] text-muted">Annual billing is 10 months&apos; price for 12, and words still reset monthly. Upgrades add the extra words right away.</p>
          </div>
          <Segmented label="Billing cycle" value={cycle} onChange={setCycle}
            options={[{ value: "annual", label: <>Annual <span className="rounded-full bg-human/12 px-1.5 text-[10.5px] font-semibold text-[#0A7A50]">2 months free</span></> }, { value: "monthly", label: "Monthly" }]} />
        </div>
        <PlanCards plans={appPlans} currentId={plan?.id ?? ""} pickedId={picked?.plan.id} billing={cycle} onChoose={(p) => openPlan({ plan: p, billing: cycle })} />
        <p className="mt-3 text-[12px] leading-relaxed text-muted">*Unlimited. {fairUseNote}</p>
      </section>

      <p className="mt-8 text-center text-[11.5px] text-muted">Payments are processed securely by our payment processor. Prices in USD, excluding tax. The API is billed separately in the <a href="/dashboard/billing" className="text-accent hover:underline">API console</a>.</p>

      <LimitModalHost />

      {planModal && billingLoaded && (() => {
        const { plan: p, billing: per } = planModal;
        const offered = !!billing?.plans_available.some((o) => o.plan === checkoutId(p) && o.billing === per);
        const canBuy = live && !subscribed && offered;
        const viaPortal = live && subscribed;
        return (
          <Modal open onClose={() => openPlan(null)} size="sm" title={canBuy || viaPortal ? `${p.name}, billed ${per === "annual" ? "annually" : "monthly"}` : NOT_LIVE}
            icon={<span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#fff6e5] text-[#9a6200]"><Info className="size-5" strokeWidth={1.75} /></span>}
            desc={viaPortal ? <>Plan and billing changes for your web app subscription are made in the billing portal, which shows the amount before you confirm. An upgrade adds the extra words right away.</>
              : canBuy ? <>
                  <span className="block">You&apos;ll go to secure checkout to pay <b className="font-semibold text-ink">{per === "annual" ? `${usd(yearly(p))} per year` : `${usd(p.monthly)} per month`}</b> (plus any tax) for {p.words === null ? "unlimited words (fair use)" : `${fmtInt(p.words)} words a month`}. Renews automatically on {renewal(per)}. Cancel anytime in Billing.</span>
                  {p.words === null && <span className="mt-2 block text-[12.5px]">{fairUseNote}</span>}
                  {consentRequired && <label className="mt-3 flex items-start gap-2.5 rounded-xl bg-bg-subtle/80 p-3 text-[12.5px] leading-relaxed text-ink-2">
                    <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]" />
                    <span>{START_NOW}</span>
                  </label>}
                </>
              : live ? <>{p.name} ({per}) isn&apos;t set up for checkout yet. Nothing has changed.</>
              : <>Checkout for {p.name} opens once billing is connected. Nothing has changed or been charged.</>}
            footer={<>
              <Btn onClick={() => openPlan(null)}>{canBuy || viaPortal ? "Cancel" : "OK"}</Btn>
              {viaPortal ? <Btn variant="primary" disabled={redirecting} onClick={() => void go(() => api.billingPortal())}>Open portal</Btn>
                : canBuy ? <Btn variant="primary" disabled={redirecting || (consentRequired && !consent)} title={consentRequired && !consent ? "Tick the box to continue" : undefined} onClick={() => { trackEvent("checkout_started", { plan: checkoutId(p), billing: per, value: purchaseValue(price(p, per), per), currency: "USD" }); void go(() => api.checkout({ kind: "plan", plan: checkoutId(p) as "app-basic", billing: per })); }}>{redirecting ? <LoaderCircle className="animate-spin" /> : null}Continue to secure checkout</Btn> : null}
            </>} />
        );
      })()}
    </>
  );
}
