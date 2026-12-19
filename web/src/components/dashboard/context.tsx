"use client";
import { AnimatePresence, motion } from "motion/react";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { CircleCheck, Info, TriangleAlert } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { ApiClientError, createDashboardClient, toApiError, type DashboardClient, type Env, type Workspace } from "@/lib/client";
import { accessToken, supabase } from "@/lib/supabase";
import { cn } from "@/lib/cn";
import { billingChoice, isAppPlan, paidPlan } from "@/lib/auth-flow";

type ToastTone = "success" | "info" | "warn";
type Toast = { id: number; title: string; desc?: string; tone: ToastTone };
type AuthState = { status: "loading" } | { status: "signed_out" } | { status: "signed_in"; user: User };

type Ctx = {
  env: Env; setEnv: (e: Env) => void;
  toast: (title: string, opts?: { desc?: string; tone?: ToastTone }) => void;
  commandOpen: boolean; setCommandOpen: (o: boolean) => void;
  navOpen: boolean; setNavOpen: (o: boolean) => void;
  /** Signed-in user (the dashboard only renders once there is one). */
  user: User;
  /** Typed API client bound to the session and the current env. */
  api: DashboardClient;
  workspace: Workspace | null; workspaceError: ApiClientError | null; refreshWorkspace: () => Promise<void>; setWorkspace: (w: Workspace) => void;
  signOut: () => Promise<void>;
};

const DashCtx = createContext<Ctx | null>(null);

export function useDash() {
  const c = useContext(DashCtx);
  if (!c) throw new Error("useDash must be used inside <DashboardProvider>");
  return c;
}

/** Display name and initials for the signed-in user. */
export function userLabel(user: User) {
  const name = String(user.user_metadata?.full_name ?? "").trim() || (user.email ?? "You").split("@")[0];
  const initials = name.split(/[\s._-]+/).filter(Boolean).map((p) => p[0]).join("").slice(0, 2).toUpperCase() || "U";
  return { name, first: name.split(/\s+/)[0], email: user.email ?? "", initials };
}

/** Session guard: renders the dashboard only for a signed-in user; otherwise sends them to /login. */
export function DashboardProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [auth, setAuth] = useState<AuthState>({ status: "loading" });

  useEffect(() => {
    let alive = true;
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => { if (alive) setAuth(data.session ? { status: "signed_in", user: data.session.user } : { status: "signed_out" }); });
    const { data: sub } = sb.auth.onAuthStateChange((_e, session) => {
      if (!alive) return;
      setAuth((prev) => session
        ? (prev.status === "signed_in" && prev.user.id === session.user.id && prev.user.updated_at === session.user.updated_at ? prev : { status: "signed_in", user: session.user })
        : { status: "signed_out" });
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  // No terms acceptance on file (e.g. someone new who used "Sign in"): the callback asks for it, then comes back here.
  const needsTerms = auth.status === "signed_in" && !auth.user.user_metadata?.terms_accepted_at;
  useEffect(() => {
    const here = encodeURIComponent(pathname + window.location.search);
    if (auth.status === "signed_out") router.replace(`/login?next=${here}`);
    else if (needsTerms) router.replace(`/auth/callback?next=${here}`);
  }, [auth.status, needsTerms, pathname, router]);

  if (auth.status !== "signed_in" || needsTerms) {
    return (
      <div className="grid min-h-dvh place-items-center bg-[#fbfbfd]" aria-busy="true">
        <div className="flex flex-col items-center gap-3 text-[13px] text-muted">
          <span className="size-6 animate-spin rounded-full border-2 border-line border-t-accent" />
          {auth.status === "loading" ? "Loading your workspace…" : needsTerms ? "One more step…" : "Redirecting to sign in…"}
        </div>
      </div>
    );
  }
  return <SignedIn user={auth.user}>{children}</SignedIn>;
}

function SignedIn({ user, children }: { user: User; children: React.ReactNode }) {
  const router = useRouter();
  // The mode survives reloads within the tab (SignedIn only renders in the browser, so this is hydration-safe).
  const [env, setEnvState] = useState<Env>(() => { try { return sessionStorage.getItem("dash.env") === "test" ? "test" : "live"; } catch { return "live"; } });
  const setEnv = useCallback((e: Env) => { setEnvState(e); try { sessionStorage.setItem("dash.env", e); } catch { /* storage blocked */ } }, []);
  const [commandOpen, setCommandOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [workspaceError, setWorkspaceError] = useState<ApiClientError | null>(null);
  const seq = useRef(0);
  const checkoutStarted = useRef(false);

  const toast = useCallback((title: string, opts?: { desc?: string; tone?: ToastTone }) => {
    const id = ++seq.current;
    setToasts((t) => [...t.slice(-2), { id, title, desc: opts?.desc, tone: opts?.tone ?? "success" }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3800);
  }, []);

  const signOut = useCallback(async () => {
    await supabase().auth.signOut().catch(() => {});
    router.replace("/login");
  }, [router]);

  const api = useMemo(() => createDashboardClient(
    async () => {
      const t = await accessToken();
      if (!t) throw new ApiClientError({ status: 401, type: "authentication_error", code: "invalid_api_key", message: "You're signed out. Sign in again." });
      return t;
    },
    () => env,
    () => { void supabase().auth.refreshSession().then(({ data }) => { if (!data.session) void signOut(); }); },
  ), [env, signOut]);

  const refreshWorkspace = useCallback(async () => {
    try { setWorkspace(await api.workspace()); setWorkspaceError(null); } catch (e) { setWorkspaceError(toApiError(e)); }
  }, [api]);

  // The workspace is the same in both modes; load it once per session.
  const apiRef = useRef(api);
  useEffect(() => { apiRef.current = api; });
  useEffect(() => {
    let alive = true;
    apiRef.current.workspace().then((w) => { if (alive) { setWorkspace(w); setWorkspaceError(null); } }, (e) => { if (alive) setWorkspaceError(toApiError(e)); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const plan = paidPlan(params.get("plan"));
    // Web app plans are confirmed on the web app's Billing page (the web app shell handles its own pages).
    if (isAppPlan(plan) && window.location.pathname.startsWith("/app")) return;
    if (!plan || !workspace || checkoutStarted.current) return;
    const period = billingChoice(params.get("billing"));
    checkoutStarted.current = true;
    const current = new URL(window.location.href);
    current.searchParams.delete("plan");
    current.searchParams.delete("billing");
    window.history.replaceState(null, "", current.pathname + current.search);
    // Never jump straight to Stripe: the Billing page shows the price, renewal and the required start-now consent first.
    if (isAppPlan(plan)) { router.replace(`/app/billing?plan=${plan}&billing=${period}#plans`); return; }
    if (workspace.plan === plan && workspace.billing === period) { router.replace("/dashboard/billing"); return; }
    router.replace(`/dashboard/billing?plan=${plan}&billing=${period}#plans`);
  }, [api, router, toast, workspace]);

  const value = useMemo<Ctx>(() => ({
    env, setEnv, toast, commandOpen, setCommandOpen, navOpen, setNavOpen, user, api,
    workspace, workspaceError, refreshWorkspace, setWorkspace, signOut,
  }), [env, setEnv, toast, commandOpen, navOpen, user, api, workspace, workspaceError, refreshWorkspace, signOut]);

  return (
    <DashCtx.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-0 z-[90] flex flex-col items-center gap-2 p-4 sm:items-end sm:p-6">
        <AnimatePresence initial={false}>
          {toasts.map((t) => {
            const Icon = t.tone === "success" ? CircleCheck : t.tone === "warn" ? TriangleAlert : Info;
            return (
              <motion.div key={t.id} layout initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.2 } }}
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
                className="pointer-events-auto flex w-full max-w-[360px] items-start gap-3 rounded-2xl bg-ink px-4 py-3 text-white shadow-[0_18px_40px_-14px_rgba(0,0,0,.55)]">
                <Icon className={cn("mt-0.5 size-[18px] shrink-0", t.tone === "success" ? "text-[#4ade80]" : t.tone === "warn" ? "text-mixed" : "text-[#7fb2ff]")} strokeWidth={1.75} />
                <div className="min-w-0">
                  <p className="text-[13.5px] font-medium">{t.title}</p>
                  {t.desc && <p className="mt-0.5 text-[12.5px] text-white/65">{t.desc}</p>}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </DashCtx.Provider>
  );
}

// ---------------------------------------------------------------- data hook

export type Query<T> = { data: T | undefined; error: ApiClientError | null; loading: boolean; reload: () => void; setData: (fn: (d: T | undefined) => T | undefined) => void };

/**
 * Loads `fn()` whenever `key` changes (null = don't load). Keeps the previous data while reloading so views don't
 * flash; `loading` is true until the current key has answered.
 */
export function useQuery<T>(key: string | null, fn: (signal: AbortSignal) => Promise<T>): Query<T> {
  const [state, setState] = useState<{ key: string | null; data?: T; error: ApiClientError | null }>({ key: null, error: null });
  const [nonce, setNonce] = useState(0);
  const fnRef = useRef(fn);
  useEffect(() => { fnRef.current = fn; });
  const full = key === null ? null : `${key}#${nonce}`;
  useEffect(() => {
    if (full === null) return;
    const ac = new AbortController();
    fnRef.current(ac.signal).then(
      (data) => { if (!ac.signal.aborted) setState({ key: full, data, error: null }); },
      (e) => { if (!ac.signal.aborted) setState((s) => ({ key: full, data: s.data, error: toApiError(e) })); },
    );
    return () => ac.abort();
  }, [full]);
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const setData = useCallback((f: (d: T | undefined) => T | undefined) => setState((s) => ({ ...s, data: f(s.data) })), []);
  return { data: state.data, error: state.key === full ? state.error : null, loading: full !== null && state.key !== full, reload, setData };
}
