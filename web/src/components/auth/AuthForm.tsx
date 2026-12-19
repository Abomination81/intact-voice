"use client";
/**
 * Sign in and create account: Google, Microsoft (Supabase "azure") or a one-time email link. No passwords.
 * Which options show comes from NEXT_PUBLIC_AUTH_PROVIDERS (default "google,azure,email").
 * Every option returns to /auth/callback, which finishes sign-in and continues to the chosen plan or /account.
 * On /signup the terms box must be ticked first; the tick is carried across the provider redirect in sessionStorage
 * (OAuth) or written at account creation (email link), and the callback records it in the user's metadata. The
 * follow-up email choice (MarketingChoice: an unticked box in the EU/EEA/UK/CH, a notice elsewhere) travels the same way.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { MailCheck, RefreshCw } from "lucide-react";
import { brand } from "@/lib/brand";
import { cn } from "@/lib/cn";
import { trackEvent } from "@/lib/consent";
import { useMarketingConsentRequired } from "@/lib/geo";
import { methodEnabled, supabase } from "@/lib/supabase";
import {
  CALLBACK_MESSAGE, METHOD_LABEL, PENDING_KEY, authDestination, authMethods, billingChoice, callbackPath, consentMetadata,
  isCallbackError, isOAuthProvider, oauthOptions, paidPlan, pendingAuth, type BillingChoice, type OAuthProvider,
} from "@/lib/auth-flow";
import { SUPABASE_LINK_MINUTES } from "@/lib/email/supabase";
import { APP_TRIAL } from "contract";
import { countWords, peekTryDraft } from "@/lib/try-draft";
import { apiPlans, appPlanFor, isApiPlan, price, usd, words, yearly, type Plan } from "@/lib/plans";
import { AuthButton, BackButton, Divider, EASE, Field, FieldError, FormAlert, TextButton, fade, inputCls } from "./primitives";
import { MarketingChoice } from "./MarketingChoice";
import { GoogleIcon, MicrosoftIcon } from "./ProviderIcons";

type Mode = "login" | "signup";
type Busy = null | OAuthProvider | "email";
const RESEND_SECONDS = 60;
const METHODS = authMethods(process.env.NEXT_PUBLIC_AUTH_PROVIDERS);
const OAUTH = METHODS.filter(isOAuthProvider);
const EMAIL = METHODS.includes("email");
const ICON: Record<OAuthProvider, React.ReactNode> = { google: <GoogleIcon />, azure: <MicrosoftIcon /> };
const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

/** The plan (API or web app) this sign-in continues to (from ?plan= or a ?next= that carries it), if any. */
function chosenPlan(search: string): { plan: Plan; billing: BillingChoice } | null {
  const dest = new URLSearchParams(authDestination(search).split("?")[1] ?? "");
  const id = paidPlan(dest.get("plan"));
  const plan = id && (apiPlans.find((p) => p.id === id) ?? appPlanFor(id));
  return plan ? { plan, billing: billingChoice(dest.get("billing")) } : null;
}

/** Plain wording for errors from the sign-in service. Never echoes raw server text. */
function friendly(err: unknown, mode: Mode): string {
  const msg = String((err as { message?: string; code?: string })?.message ?? "") + " " + String((err as { code?: string })?.code ?? "");
  if (/not configured|fetch|network|load failed/i.test(msg)) return "Can't reach the sign-in service. Try again in a moment.";
  if (/not enabled|unsupported provider|provider_disabled/i.test(msg)) return CALLBACK_MESSAGE.provider_disabled;
  if (/rate limit|too many|after \d+ seconds|over_email_send_rate_limit/i.test(msg)) return "Too many requests. Wait a minute, then try again.";
  if (mode === "login" && /signups? not allowed|otp_disabled|user not found/i.test(msg)) return "We couldn't find an account for that email. Check the address, or create an account.";
  return "Something went wrong. Try again, or use another option.";
}

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const id = useId();
  const signup = mode === "signup";
  const agreeRef = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<"choices" | "link">(OAUTH.length ? "choices" : "link");
  // Show only providers switched on in Supabase (public settings), so a button never leads to a dead end.
  // Buttons appear only after the check confirms a provider is enabled.
  const [oauth, setOauth] = useState<typeof OAUTH>([]);
  useEffect(() => {
    let live = true;
    void Promise.all(OAUTH.map(async (p) => [p, await methodEnabled(p)] as const)).then((rows) => {
      if (live) setOauth(rows.filter(([, on]) => on).map(([p]) => p));
    });
    return () => { live = false; };
  }, []);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<Busy>(null);
  const [errors, setErrors] = useState<{ email?: string; agree?: string; form?: string }>({});
  const [agreed, setAgreed] = useState(false);
  const marketingRequired = useMarketingConsentRequired();
  const [marketing, setMarketing] = useState(false);
  /** The box's value where it is shown; null where the notice is shown instead (the default rule applies). */
  const marketingChoice = signup && marketingRequired ? marketing : null;
  const [sent, setSent] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [chosen, setChosen] = useState<{ plan: Plan; billing: BillingChoice } | null>(null);
  const [continuation, setContinuation] = useState("/account");
  /** Words in a draft carried over from the home page's "Try it on your own draft" box, if any. */
  const [draftWords, setDraftWords] = useState(0);
  const blocked = signup && !agreed;

  // Read the plan being continued to and any error the callback sent back; skip the page if already signed in.
  useEffect(() => {
    let alive = true;
    queueMicrotask(() => {
      if (!alive) return;
      const search = window.location.search;
      setContinuation(authDestination(search));
      setChosen(chosenPlan(search));
      setDraftWords(countWords(peekTryDraft() ?? ""));
      const reason = new URLSearchParams(search).get("error");
      if (isCallbackError(reason)) setErrors({ form: CALLBACK_MESSAGE[reason] });
    });
    try {
      supabase().auth.getSession().then(({ data }) => {
        if (alive && data.session) router.replace(authDestination(window.location.search));
      }).catch(() => {});
    } catch { /* Sign-in service not configured: the page still renders and reports it on use. */ }
    return () => { alive = false; };
  }, [router]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  /** On /signup nothing starts until the terms box is ticked. */
  const needAgreement = () => {
    if (!blocked) return false;
    setErrors({ agree: "Tick the box to agree before you continue." });
    agreeRef.current?.focus();
    return true;
  };

  const redirectTo = () => new URL(callbackPath(window.location.search), window.location.origin).href;

  const startOAuth = async (provider: OAuthProvider) => {
    if (busy) return;
    if (needAgreement()) return;
    setErrors({});
    setBusy(provider);
    try {
      if (!(await methodEnabled(provider))) throw new Error("provider is not enabled");
      if (signup) trackEvent("signup_started", { provider }); // the method chosen, nothing about the person
      const consentAt = signup ? new Date().toISOString() : null;
      try { sessionStorage.setItem(PENDING_KEY, pendingAuth(provider, mode, consentAt, undefined, marketingChoice)); } catch { /* storage blocked: the callback asks for consent instead */ }
      const { error } = await supabase().auth.signInWithOAuth({ provider, options: oauthOptions(provider, redirectTo()) });
      if (error) throw error;
      // The browser is now on its way to the provider; keep the button busy.
    } catch (err) {
      setErrors({ form: friendly(err, mode) });
      setBusy(null);
    }
  };

  const sendLink = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    if (needAgreement()) return;
    if (!isEmail(email)) { setErrors({ email: "Enter a valid email address." }); return; }
    setErrors({});
    setBusy("email");
    try {
      if (!(await methodEnabled("email"))) throw new Error("provider is not enabled");
      if (signup) trackEvent("signup_started", { provider: "email" }); // never the address
      const { error } = await supabase().auth.signInWithOtp({
        email: email.trim(),
        options: {
          emailRedirectTo: redirectTo(),
          shouldCreateUser: signup,
          // Recorded when the account is created, so it holds even if the link is opened in a new tab.
          ...(signup ? { data: { ...consentMetadata(new Date().toISOString()), ...(marketingChoice === null ? {} : { marketing_emails: marketingChoice }) } } : {}),
        },
      });
      if (error) throw error;
      setSent(email.trim());
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      setErrors({ form: friendly(err, mode) });
    } finally {
      setBusy(null);
    }
  };

  const locked = busy !== null;
  const other = signup ? "/login" : "/signup";
  const otherHref = continuation === "/account" ? other : `${other}?next=${encodeURIComponent(continuation)}`;

  return (
    <div>
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
        <h1 className="font-display text-[28px] font-bold leading-[1.15] tracking-[-0.03em] sm:text-[32px]">
          {signup ? (chosen ? `Create your ${brand.name} account` : `Try ${APP_TRIAL.words} words free.`) : `Sign in to ${brand.name}`}
        </h1>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">
          {signup
            ? chosen ? <>No password needed. After this you&apos;ll confirm {chosen.plan.name} on the Billing page, then pay.</> : "Continue with Google or Microsoft and your first rewrite is free. No card, no password. Choose a plan when you want more."
            : chosen ? <>No password needed. You&apos;ll continue to {chosen.plan.name} on the Billing page.</> : "No password needed. Pick how you want to sign in."}
        </p>
        {signup && !chosen && draftWords > 0 && (
          <p className="mt-3 rounded-xl bg-accent-soft px-3.5 py-2.5 text-[14px] text-accent-ink">Your draft ({draftWords} words) will be waiting in the editor.</p>
        )}
      </motion.div>

      {signup && chosen && !sent && <PlanSummary plan={chosen.plan} billing={chosen.billing} />}

      {signup && !sent && (
        <div className="mt-6">
          <label htmlFor={`${id}-agree`} className={cn("flex cursor-pointer items-start gap-3 rounded-xl bg-bg-subtle p-3.5 text-[13px] leading-relaxed text-ink-2 hairline", errors.agree && "shadow-[inset_0_0_0_1px_var(--ai)]")}>
            <input ref={agreeRef} id={`${id}-agree`} type="checkbox" checked={agreed} onChange={(e) => { setAgreed(e.target.checked); if (e.target.checked) setErrors((x) => ({ ...x, agree: undefined })); }}
              className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]" aria-invalid={!!errors.agree} aria-describedby={cn(`${id}-agree-who`, errors.agree && `${id}-agree-err`)} />
            <span>
              I agree to the{" "}
              <Link href="/legal/terms" target="_blank" className="font-medium text-accent hover:underline">Terms of Service</Link> and{" "}
              <Link href="/legal/acceptable-use" target="_blank" className="font-medium text-accent hover:underline">Acceptable Use Policy</Link>, and I
              understand all payments are final and non-refundable.
              <span id={`${id}-agree-who`} className="mt-1.5 block text-[12.5px] text-muted">
                I&apos;m 18 or over, and I&apos;m not a student, a school or a government body.
              </span>
            </span>
          </label>
          <FieldError id={`${id}-agree-err`} error={errors.agree} />
          <div className="mt-3">
            <MarketingChoice id={id} required={marketingRequired} checked={marketing} onChange={setMarketing} />
          </div>
        </div>
      )}

      <div className={signup ? "mt-5" : "mt-8"}>
        <AnimatePresence mode="wait" initial={false}>
          {sent ? (
            <motion.div key="sent" {...fade}>
              <LinkSent email={sent} cooldown={cooldown} busy={busy === "email"} onResend={() => void sendLink()}
                onChange={() => { setSent(null); setView("link"); }} />
            </motion.div>
          ) : view === "choices" ? (
            <motion.div key="choices" {...fade} className="grid gap-3">
              <AnimatePresence>{errors.form && <FormAlert>{errors.form}</FormAlert>}</AnimatePresence>
              {oauth.map((p, i) => (
                <motion.div key={p} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE, delay: 0.05 + i * 0.04 }}>
                  <AuthButton icon={ICON[p]} loading={busy === p} loadingLabel={`Opening ${METHOD_LABEL[p]}…`} disabled={locked} blocked={blocked} onClick={() => void startOAuth(p)}>
                    Continue with {METHOD_LABEL[p]}
                  </AuthButton>
                </motion.div>
              ))}
              {EMAIL && (
                <>
                  {oauth.length > 0 && <Divider />}
                  <AuthButton icon={<MailCheck className="size-[18px] text-accent" strokeWidth={1.75} />} disabled={locked} blocked={blocked}
                    onClick={() => { if (!needAgreement()) { setErrors({}); setView("link"); } }}>
                    Email me a sign-in link
                  </AuthButton>
                  {signup && !chosen && oauth.length > 0 && <p className="text-center text-[12.5px] text-caption">Email sign-in doesn&apos;t include the free try.</p>}
                  <p className="text-center text-[12.5px] text-caption">Why no password? There&apos;s nothing for us to leak.</p>
                </>
              )}
            </motion.div>
          ) : (
            <motion.form key="link" {...fade} noValidate onSubmit={(e) => void sendLink(e)} className="grid gap-4">
              <AnimatePresence>{errors.form && <FormAlert>{errors.form}</FormAlert>}</AnimatePresence>
              <Field id={`${id}-email`} label="Email address" error={errors.email} hint="We'll email you a one-time link that signs you in.">
                <input id={`${id}-email`} type="email" inputMode="email" autoComplete="email" autoFocus={oauth.length > 0} maxLength={254} value={email} disabled={locked}
                  onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" aria-invalid={!!errors.email}
                  aria-describedby={errors.email ? `${id}-email-err` : undefined} className={inputCls(!!errors.email)} />
              </Field>
              <AuthButton type="submit" variant="primary" loading={busy === "email"} loadingLabel="Sending…" disabled={locked} blocked={blocked}
                icon={<MailCheck className="size-[18px]" strokeWidth={1.75} />}>
                Email me a sign-in link
              </AuthButton>
              {oauth.length > 0 && <BackButton onClick={() => { setErrors({}); setView("choices"); }} disabled={locked} />}
            </motion.form>
          )}
        </AnimatePresence>
      </div>

      <p className="mt-9 border-t border-line pt-6 text-center text-[14px] text-muted">
        {signup ? "Already have an account?" : `New to ${brand.name}?`}{" "}
        <Link href={otherHref} className="rounded font-semibold text-accent underline-offset-4 hover:text-accent-ink hover:underline">
          {signup ? "Sign in" : "Create an account"}
        </Link>
      </p>
      {signup && (
        <p className="mt-4 text-center text-[12px] leading-relaxed text-muted">
          We keep your email and which sign-in method you use. How we handle your data is in the{" "}
          <Link href="/legal/privacy" className="text-ink-2 underline underline-offset-2 hover:text-ink">Privacy Policy</Link>.
        </p>
      )}
    </div>
  );
}

function LinkSent({ email, cooldown, busy, onResend, onChange }: {
  email: string; cooldown: number; busy: boolean; onResend: () => void; onChange: () => void;
}) {
  return (
    <div className="grid gap-5" aria-live="polite">
      <div className="rounded-2xl bg-bg-subtle p-6 text-center hairline">
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 18 }}
          className="mx-auto grid size-14 place-items-center rounded-2xl bg-ink text-white">
          <MailCheck className="size-6" strokeWidth={1.75} aria-hidden />
        </motion.div>
        <h2 className="mt-4 font-display text-[21px] font-bold tracking-[-0.02em]">Check your inbox</h2>
        <p className="mt-1.5 text-[14px] leading-relaxed text-muted">
          We sent a sign-in link to
          <br />
          <span className="break-all font-medium text-ink">{email}</span>
        </p>
        <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
          It works once and expires in {SUPABASE_LINK_MINUTES} minutes. Open it in this browser. Check spam if it isn&apos;t there in a minute.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[13.5px]">
        <TextButton onClick={onResend} disabled={cooldown > 0 || busy}>
          {busy ? "Sending…" : cooldown > 0 ? <span className="text-muted">Resend in {Math.floor(cooldown / 60)}:{String(cooldown % 60).padStart(2, "0")}</span> : "Resend link"}
        </TextButton>
        <TextButton onClick={onChange} disabled={busy}>Use a different email</TextButton>
      </div>
    </div>
  );
}

/** The plan this signup continues to: price, allowance and renewal. The start-now consent comes later, on Billing. */
function PlanSummary({ plan, billing }: { plan: Plan; billing: BillingChoice }) {
  const annual = billing === "annual";
  const each = price(plan, billing);
  return (
    <section aria-label="Your plan" className="mt-6 rounded-2xl bg-white p-4 text-[13px] leading-relaxed text-ink-2 shadow-[var(--shadow-card)] hairline">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-display text-[16px] font-bold tracking-[-0.01em] text-ink">{plan.name}{isApiPlan(plan) ? " · API" : " · web app"}</p>
        <p className="tabular-nums text-ink"><span className="font-display text-[18px] font-bold">{usd(each, each % 1 !== 0)}</span><span className="text-muted"> / mo</span></p>
      </div>
      <p className="mt-0.5 text-[12.5px] text-muted">
        {plan.words === null ? "Unlimited words (fair use)" : `${words(plan.words)} words a month`} · {annual ? `billed ${usd(yearly(plan), !Number.isInteger(Math.round(yearly(plan) * 100) / 100))} yearly` : "billed monthly"}
      </p>
      <p className="mt-2.5 flex items-center gap-1.5 border-t border-line pt-2.5 text-[12.5px] text-ink-2">
        <RefreshCw className="size-3.5 shrink-0 text-muted" strokeWidth={1.75} aria-hidden />
        Renews automatically. Cancel anytime in Billing.
      </p>
    </section>
  );
}
