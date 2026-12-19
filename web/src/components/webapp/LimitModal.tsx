"use client";
/**
 * The way forward at the word limit: upgrade to the next plan (through Billing's confirmation, or the Stripe portal for
 * an existing subscription), turn on pay as you go with a monthly cap (saved on the account), or wait for the reset.
 * Opened from the editor (a 402 or a pre-check), the limit banner and Usage; one host per page.
 */
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useState, useSyncExternalStore } from "react";
import { ArrowUpRight, CalendarClock, Check, Coins, Gauge, LoaderCircle } from "lucide-react";
import { checkoutId, price, usd, yearly } from "@/lib/plans";
import { toApiError } from "@/lib/client";
import { cn } from "@/lib/cn";
import { useDash } from "@/components/dashboard/context";
import { Btn, EASE, Modal, Segmented } from "@/components/dashboard/ui";
import { capWords, useAllowance } from "./allowance";
import { useApp } from "./context";

export type LimitChoice = "upgrade" | "payg";

let modal: { open: boolean; choice: LimitChoice; need: number | null } = { open: false, choice: "upgrade", need: null };
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const setModal = (m: Partial<typeof modal>) => { modal = { ...modal, ...m }; listeners.forEach((l) => l()); };
/** `need`: words the refused run needed, when known. */
export const openLimitModal = (choice: LimitChoice = "upgrade", need: number | null = null) => setModal({ open: true, choice, need });

const fmtInt = (v: number) => Math.round(v).toLocaleString("en-US");

export function LimitModalHost() {
  const m = useSyncExternalStore(subscribe, () => modal, () => modal);
  const { toast } = useDash();
  const { api, setAccount } = useApp();
  const router = useRouter();
  const a = useAllowance();
  const [cap, setCap] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  if (!a || !a.hasPlan) return null;
  const next = a.next;
  const close = () => { setModal({ open: false }); setCap(null); };
  const canPayg = a.account.overage.available;
  const choice: LimitChoice = !next ? "payg" : !canPayg ? "upgrade" : m.choice;
  const pickedCap = cap ?? a.cap;

  const title = a.capReached ? `You've reached your ${usd(a.cap, false)} pay-as-you-go cap`
    : a.reached ? "You've used this month's words"
    : m.need !== null ? "Not enough words left for this draft"
    : a.ratio >= 0.8 ? "Running low on words"
    : "When your words run out";
  const desc = a.reached || a.capReached
    ? <>Rewrites and checks are paused until your words reset on {a.resetsLong}. Pick how you&apos;d like to keep going, or wait.</>
    : <>{fmtInt(a.left)} words left until {a.resetsLong}{m.need !== null ? <>; this one needs {fmtInt(m.need)}</> : null}. Choose what happens when they run out.</>;

  const confirm = async () => {
    if (choice === "upgrade" && next) {
      close();
      // Billing shows the price, renewal and the start-now consent (or sends a subscriber to the Stripe portal).
      router.push(`/app/billing?plan=${checkoutId(next)}&billing=${a.billing}#plans`);
      return;
    }
    setSaving(true);
    try {
      setAccount(await api.setOverage({ enabled: true, cap_usd: pickedCap as 10 | 20 | 50 | 100 }));
      toast(a.enabled ? "Cap saved" : "Pay as you go on", { desc: `${usd(a.rate)} per 1,000 words past your allowance, up to ${usd(pickedCap, false)} this month.` });
      close();
    } catch (e) {
      toast("Couldn't turn on pay as you go", { desc: toApiError(e).message, tone: "warn" });
    } finally { setSaving(false); }
  };

  return (
    <Modal open={m.open} onClose={close} size="lg" title={title} desc={desc}
      icon={<span className={cn("grid size-10 shrink-0 place-items-center rounded-2xl", a.reached ? "bg-[#FEF4E2] text-[#92560A]" : "bg-accent-soft text-accent")}><Gauge className="size-5" strokeWidth={1.75} /></span>}
      footer={<>
        <Btn variant="ghost" onClick={close} className="mr-auto"><CalendarClock strokeWidth={1.75} />Wait until {a.resets}</Btn>
        <Btn variant="accent" onClick={() => void confirm()} disabled={saving || (choice === "payg" && !canPayg)} data-autofocus>
          {saving && <LoaderCircle className="animate-spin" />}
          {choice === "upgrade" && next ? <>Upgrade to {next.name}<ArrowUpRight strokeWidth={1.75} /></> : a.enabled ? <>Save {usd(pickedCap, false)} cap</> : <>Turn on pay as you go</>}
        </Btn>
      </>}>
      <div role="radiogroup" aria-label="How to keep going" className="grid gap-3 sm:grid-cols-2">
        {next && (
          <Option on={choice === "upgrade"} onSelect={() => setModal({ choice: "upgrade" })} icon={ArrowUpRight} title={`Upgrade to ${next.name}`}
            price={<>{usd(price(next, a.billing))}<span className="text-[13px] font-normal text-muted"> / mo</span></>}
            sub={next.words === null ? "Unlimited words (fair use)" : `${fmtInt(next.words)} words a month${a.billing === "annual" ? ", billed yearly" : ""}`} />
        )}
        {canPayg && (
          <Option on={choice === "payg"} onSelect={() => setModal({ choice: "payg" })} icon={Coins} title="Pay as you go"
            price={<>{usd(a.rate)}<span className="text-[13px] font-normal text-muted"> / 1,000 words</span></>}
            sub="Only past your allowance, up to a monthly cap" />
        )}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={choice} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25, ease: EASE }}
          className="mt-4 rounded-2xl bg-bg-subtle/70 p-4 text-[13.5px]">
          {choice === "upgrade" && next ? (
            <dl className="space-y-2.5">
              <Row k="New plan" v={<>{next.name} · {usd(price(next, a.billing))} / mo{a.billing === "annual" ? <>, billed {usd(yearly(next))} yearly</> : ", billed monthly"}</>} />
              <Row k="Words this month" v={next.words === null ? "Unlimited (fair use) from the change" : <>{fmtInt(next.words)} a month; the difference is added right away</>} />
              <Row k="You pay" v="The difference for the rest of your term, prorated" />
              <p className="border-t border-line pt-2.5 text-[12px] leading-relaxed text-muted">
                You&apos;ll see the exact amount before you confirm. Your renewal date doesn&apos;t change.
              </p>
            </dl>
          ) : (
            <div>
              <p className="mb-2 text-[12.5px] font-medium text-ink-2">Monthly cap</p>
              <Segmented label="Pay-as-you-go cap" size="sm" value={String(pickedCap)} onChange={(v) => setCap(Number(v))}
                options={a.account.overage.cap_options_usd.map((c) => ({ value: String(c), label: usd(c, false) }))} />
              <dl className="mt-4 space-y-2.5">
                <Row k="Covers" v={<>Up to {fmtInt(capWords(pickedCap, a.rate))} extra words this month</>} />
                <Row k="Billed" v="After the month closes, per started 1,000 words per run" />
                <Row k="At the cap" v={`Runs pause until ${a.resets}`} />
              </dl>
              {a.breakEven !== null && next && (
                <p className="mt-3 border-t border-line pt-2.5 text-[12px] leading-relaxed text-muted">
                  Past <b className="font-semibold text-ink-2 tabular-nums">{fmtInt(a.breakEven)}</b> extra words in a month, {next.name} costs less than paying as you go. You can switch this off any time in Billing.
                </p>
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </Modal>
  );
}

function Option({ on, onSelect, icon: Icon, title, price: p, sub }: { on: boolean; onSelect: () => void; icon: typeof Coins; title: string; price: React.ReactNode; sub: string }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onSelect}
      className={cn("relative rounded-2xl p-4 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent", on ? "bg-accent-soft/50 ring-2 ring-accent" : "hairline hover:bg-bg-subtle")}>
      <span className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-[14px] font-semibold text-ink"><Icon className="size-4 text-accent" strokeWidth={1.75} />{title}</span>
        <span className={cn("grid size-5 place-items-center rounded-full transition-colors", on ? "bg-accent text-white" : "ring-1 ring-inset ring-line-strong")}>{on && <Check className="size-3" strokeWidth={3} />}</span>
      </span>
      <span className="mt-3 block font-display text-[22px] font-semibold tracking-[-0.02em] tabular-nums">{p}</span>
      <span className="mt-0.5 block text-[12.5px] text-muted">{sub}</span>
    </button>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
      <dt className="shrink-0 text-muted">{k}</dt>
      <dd className="font-medium text-ink tabular-nums sm:text-right">{v}</dd>
    </div>
  );
}
