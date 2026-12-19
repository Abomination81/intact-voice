"use client";
/**
 * /auth/callback: where Google, Microsoft, email links, identity linking and email-change confirmations return.
 * 1. Reads the URL (PKCE ?code=, an email ?token_hash=, or an error) and clears it from the address bar.
 * 2. Exchanges the code for a session (exchangeCodeForSession) or verifies the token hash (verifyOtp).
 * 3. Writes the signup consent carried across the redirect, asks for it if the account has none, and counts a new
 *    sign-up once (no personal data).
 * 4. Tells the website who signed in (lib/lifecycle-client.ts, fire and forget): the free try and, for a new account,
 *    the welcome email and the marketing-email choice made at signup.
 * 5. Continues to the plan's Billing confirmation, or /account (see src/lib/auth-flow.ts).
 * Failures go back to /login or /signup with a plain reason, where the other options are.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { LogoMark } from "@/components/brand/Logo";
import { signInProvider, type Provider } from "@/lib/analytics-events";
import { trackEvent } from "@/lib/consent";
import { useMarketingConsentRequired } from "@/lib/geo";
import { marketingFromMetadata, notifySignIn } from "@/lib/lifecycle-client";
import { supabase } from "@/lib/supabase";
import {
  PENDING_KEY, afterSignIn, callbackError, parseCallback, readPendingAuth, retryPath, type PendingAuth, type SignedInUser,
} from "@/lib/auth-flow";
import { AuthShell } from "./AuthShell";
import { MarketingChoice } from "./MarketingChoice";
import { AuthButton, EASE, FieldError, FormAlert, TextButton } from "./primitives";

type Outcome = { kind: "go"; to: string } | { kind: "consent"; next: string; user: SignedInUser; provider?: Provider };

async function finish(): Promise<Outcome> {
  const params = parseCallback(window.location.search, window.location.hash);
  // The code or token is single-use; keep it out of history, logs and anything copied from the address bar.
  window.history.replaceState(null, "", "/auth/callback");
  let pending: PendingAuth | null = null;
  try {
    pending = readPendingAuth(sessionStorage.getItem(PENDING_KEY));
    sessionStorage.removeItem(PENDING_KEY);
  } catch { /* storage blocked */ }
  const fail = (reason: Parameters<typeof retryPath>[1]): Outcome => ({ kind: "go", to: retryPath(pending?.intent, reason, params.next) });

  if (params.kind === "error") return fail(params.reason);
  let sb;
  try { sb = supabase(); } catch { return fail("failed"); }
  if (params.kind === "code") {
    const { error } = await sb.auth.exchangeCodeForSession(params.code);
    if (error) return fail(callbackError(error.code, error.message));
  } else if (params.kind === "token_hash") {
    const { error } = await sb.auth.verifyOtp({ token_hash: params.tokenHash, type: params.type });
    if (error) return fail(callbackError(error.code, error.message));
  }

  const { data } = await sb.auth.getSession();
  const user = data.session?.user;
  if (!user) return { kind: "go", to: params.next === "/account" ? "/login" : `/login?next=${encodeURIComponent(params.next)}` };

  const step = afterSignIn(user, pending?.consentAt ?? null);
  const provider = signInProvider(user); // "google" | "azure" | "email": the sign-in method, never who signed in
  if (step.needsConsent) return { kind: "consent", next: params.next, user, provider };
  if (step.update) {
    const { error } = await sb.auth.updateUser({ data: step.update });
    if (error) return { kind: "consent", next: params.next, user, provider };
  }
  if (step.trackSignUp) trackEvent("sign_up", { provider }); // event name and method only, never an email or name (src/lib/consent.ts)
  // Free try + follow-up emails (welcome on a new account's first sign-in). Fire and forget: never delays the redirect.
  const marketing = pending?.marketing ?? marketingFromMetadata(user.user_metadata);
  if (data.session) notifySignIn(data.session.access_token, marketing, marketing === null ? null : "signup_checkbox");
  return { kind: "go", to: params.next };
}

export function CallbackScreen() {
  const router = useRouter();
  // One exchange per mount, including StrictMode, while later visits get a fresh exchange.
  const started = useRef<Promise<Outcome> | null>(null);
  const [consent, setConsent] = useState<null | { next: string; user: SignedInUser; provider?: Provider }>(null);

  useEffect(() => {
    let alive = true;
    started.current ??= finish().catch((): Outcome => ({ kind: "go", to: "/login?error=failed" }));
    void started.current.then((o) => {
      if (!alive) return;
      if (o.kind === "go") router.replace(o.to);
      else setConsent({ next: o.next, user: o.user, provider: o.provider });
    });
    return () => { alive = false; };
  }, [router]);

  if (consent) return <AuthShell><ConsentStep next={consent.next} user={consent.user} provider={consent.provider} /></AuthShell>;

  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden bg-white px-4">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}
        className="relative w-full max-w-[360px] rounded-[24px] border border-line bg-white p-8 text-center" aria-busy="true">
        <motion.div className="mx-auto w-fit" animate={{ scale: [1, 1.06, 1] }} transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}>
          <LogoMark className="size-12" />
        </motion.div>
        <h1 className="mt-5 font-display text-[22px] font-bold tracking-[-0.02em]">Signing you in</h1>
        <p className="mt-2 text-[14px] text-muted" role="status">This takes a second.</p>
      </motion.div>
    </main>
  );
}

/** Shown when the account has no terms acceptance on file, e.g. someone new who used "Sign in" instead of "Create account". */
function ConsentStep({ next, user, provider }: { next: string; user: SignedInUser; provider?: Provider }) {
  const router = useRouter();
  const id = useId();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needTick, setNeedTick] = useState(false);
  const marketingRequired = useMarketingConsentRequired();
  const [marketing, setMarketing] = useState(false);

  const accept = async () => {
    if (busy) return;
    if (!agreed) { setNeedTick(true); return; }
    setBusy(true);
    setError(null);
    const step = afterSignIn(user, new Date().toISOString());
    try {
      const { error: e } = await supabase().auth.updateUser({ data: step.update ?? {} });
      if (e) throw e;
      if (step.trackSignUp) trackEvent("sign_up", { provider });
      const { data } = await supabase().auth.getSession();
      if (data.session) notifySignIn(data.session.access_token, marketingRequired ? marketing : null, "consent_step");
      router.replace(next);
    } catch {
      setError("We couldn't save that. Check your connection and try again.");
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { error } = await supabase().auth.signOut({ scope: "local" });
      if (error) throw error;
      router.replace("/login");
    } catch { setError("We couldn't sign you out. Please try again."); setBusy(false); }
  };

  return (
    <div>
      <h1 className="font-display text-[28px] font-bold leading-[1.15] tracking-[-0.03em] sm:text-[32px]">One more step</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">Agree to the terms to finish setting up your account.</p>
      <div className="mt-6 grid gap-4">
        <AnimatePresence>{error && <FormAlert>{error}</FormAlert>}</AnimatePresence>
        <div>
          <label htmlFor={`${id}-agree`} className="flex cursor-pointer items-start gap-3 rounded-xl bg-bg-subtle p-3.5 text-[13px] leading-relaxed text-ink-2 hairline">
            <input id={`${id}-agree`} type="checkbox" checked={agreed} onChange={(e) => { setAgreed(e.target.checked); setNeedTick(false); }}
              className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]" aria-invalid={needTick} />
            <span>
              I agree to the{" "}
              <Link href="/legal/terms" target="_blank" className="font-medium text-accent hover:underline">Terms of Service</Link> and{" "}
              <Link href="/legal/acceptable-use" target="_blank" className="font-medium text-accent hover:underline">Acceptable Use Policy</Link>, and I
              understand all payments are final and non-refundable.
              <span className="mt-1.5 block text-[12.5px] text-muted">I&apos;m 18 or over, and I&apos;m not a student, a school or a government body.</span>
            </span>
          </label>
          <FieldError id={`${id}-agree-err`} error={needTick ? "Tick the box to agree before you continue." : undefined} />
        </div>
        <MarketingChoice id={id} required={marketingRequired} checked={marketing} onChange={setMarketing} />
        <AuthButton variant="primary" blocked={!agreed} disabled={busy} loading={busy} loadingLabel="Saving…" icon={<ArrowRight className="size-[18px]" strokeWidth={1.9} />} onClick={() => void accept()}>
          Continue
        </AuthButton>
        <TextButton className="justify-self-center text-muted" onClick={() => void cancel()} disabled={busy}>Cancel and sign out</TextButton>
      </div>
    </div>
  );
}
