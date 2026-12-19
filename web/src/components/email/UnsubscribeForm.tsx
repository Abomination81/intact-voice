"use client";
/** The unsubscribe page's single action: POST to /api/email/unsubscribe (the same endpoint mail apps call one-click). */
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { brand } from "@/lib/brand";

type State = { kind: "ready" } | { kind: "busy" } | { kind: "done" } | { kind: "error"; message: string };

export function UnsubscribeForm({ token }: { token: string }) {
  const [state, setState] = useState<State>(token ? { kind: "ready" } : { kind: "error", message: "This unsubscribe link is incomplete. Open it again from the email, or reply to the email and we'll do it by hand." });

  const unsubscribe = async () => {
    setState({ kind: "busy" });
    try {
      const res = await fetch(`/api/email/unsubscribe?token=${encodeURIComponent(token)}`, { method: "POST", cache: "no-store" });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      setState(res.ok && body.ok ? { kind: "done" } : { kind: "error", message: body.error ?? "Something went wrong. Try again in a minute." });
    } catch {
      setState({ kind: "error", message: "We couldn't reach the server. Check your connection and try again." });
    }
  };

  if (state.kind === "done") {
    return (
      <div role="status">
        <h1 className="font-display text-[28px] font-bold leading-tight tracking-[-0.03em] text-ink">You&apos;re unsubscribed.</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">No more tips or product emails from {brand.name}. Sign-in links, receipts and security notices still reach you while your account is open.</p>
      </div>
    );
  }
  return (
    <div>
      <h1 className="font-display text-[28px] font-bold leading-tight tracking-[-0.03em] text-ink">Unsubscribe from {brand.name} emails?</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted">You&apos;ll stop getting the free-try, tips and product emails. Sign-in links, receipts and security notices still reach you while your account is open.</p>
      {state.kind === "error" && <p role="alert" className="mt-4 text-[14px] font-medium leading-relaxed text-ink">{state.message}</p>}
      {token && (
        <Button size="lg" className="mt-6 w-full sm:w-auto" onClick={() => void unsubscribe()} disabled={state.kind === "busy"} aria-busy={state.kind === "busy"}>
          {state.kind === "busy" ? "Unsubscribing…" : "Unsubscribe"}
        </Button>
      )}
    </div>
  );
}
