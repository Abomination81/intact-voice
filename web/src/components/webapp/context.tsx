"use client";
/**
 * Web app session state, on top of the dashboard's session guard (DashboardProvider: Supabase sign-in, toasts):
 *   - an `/app/v1` client bound to the session,
 *   - the web app account (plan, allowance, pay as you go), refreshed after every run,
 *   - whether the service answers at all (`conn`): "offline" means the API host isn't reachable (not deployed yet, or
 *     down), and every page then says so instead of showing numbers,
 *   - `dirty`: the editor holds a result that hasn't been copied (results are never stored, so leaving loses it).
 * Development only: `?sandbox=1` runs jobs in the engine's test mode (simulated scores, never billed) and shows a banner.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ApiClientError, createAppClient, toApiError, type AppAccount, type AppClient } from "@/lib/client";
import { accessToken, supabase } from "@/lib/supabase";
import { useDash } from "@/components/dashboard/context";

export type Conn = "loading" | "ok" | "offline" | "error";

type Ctx = {
  api: AppClient;
  sandbox: boolean;
  account: AppAccount | null;
  conn: Conn;
  accountError: ApiClientError | null;
  refreshAccount: () => Promise<void>;
  setAccount: (a: AppAccount) => void;
  dirty: boolean;
  setDirty: (v: boolean) => void;
};

const AppCtx = createContext<Ctx | null>(null);

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp must be used inside <AppProvider>");
  return c;
}

/** True when an error means the service can't be reached (as opposed to answering with an error). */
export const isOffline = (e: ApiClientError | null) =>
  !!e && (e.code === "network_error" || e.status === 502 || (e.status === 503 && !["overloaded", "capacity_unavailable", "billing_unavailable"].includes(e.code)));

const readSandbox = () => {
  if (process.env.NODE_ENV === "production") return false;
  try {
    const q = new URLSearchParams(window.location.search).get("sandbox");
    if (q === "1") sessionStorage.setItem("app.sandbox", "1");
    if (q === "0") sessionStorage.removeItem("app.sandbox");
    return sessionStorage.getItem("app.sandbox") === "1";
  } catch { return false; }
};

export function AppProvider({ children }: { children: React.ReactNode }) {
  const { signOut } = useDash();
  // AppProvider renders only after sign-in (inside DashboardProvider), i.e. in the browser: reading storage is safe.
  const [sandbox] = useState(readSandbox);
  const [account, setAccount] = useState<AppAccount | null>(null);
  const [conn, setConn] = useState<Conn>("loading");
  const [accountError, setAccountError] = useState<ApiClientError | null>(null);
  const [dirty, setDirty] = useState(false);

  const api = useMemo(() => createAppClient(
    async () => {
      const t = await accessToken();
      if (!t) throw new ApiClientError({ status: 401, type: "authentication_error", code: "invalid_api_key", message: "You're signed out. Sign in again." });
      return t;
    },
    () => (sandbox ? "test" : "live"),
    () => { void supabase().auth.refreshSession().then(({ data }) => { if (!data.session) void signOut(); }); },
  ), [sandbox, signOut]);

  const load = useCallback(async () => {
    try {
      setAccount(await api.account());
      setAccountError(null);
      setConn("ok");
    } catch (e) {
      const err = toApiError(e);
      setAccountError(err);
      setConn(isOffline(err) ? "offline" : "error");
    }
  }, [api]);

  const first = useRef(true);
  useEffect(() => {
    if (!first.current) return;
    first.current = false;
    void load();
  }, [load]);

  // Results are never stored: warn before the tab closes or reloads with a result that hasn't been copied.
  useEffect(() => {
    if (!dirty) return;
    const onLeave = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", onLeave);
    // In-app links unmount the editor too: confirm before following one.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || e.metaKey || e.ctrlKey || e.shiftKey || a.href.startsWith("mailto:")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || (url.pathname === window.location.pathname && url.hash)) return;
      if (!window.confirm("Your rewrite hasn't been copied. Nothing is saved, so it will be gone if you leave this page. Leave anyway?")) {
        e.preventDefault();
        e.stopPropagation();
      } else setDirty(false);
    };
    document.addEventListener("click", onClick, true);
    return () => { window.removeEventListener("beforeunload", onLeave); document.removeEventListener("click", onClick, true); };
  }, [dirty]);

  const value = useMemo<Ctx>(() => ({ api, sandbox, account, conn, accountError, refreshAccount: load, setAccount, dirty, setDirty }),
    [api, sandbox, account, conn, accountError, load, dirty]);
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}
