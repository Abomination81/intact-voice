"use client";
/**
 * /account: the landing after sign-in when no plan was picked. Web app plan only → /app; API plan only → /dashboard;
 * no plan but the web app free try is unused → /app (the editor); both (or neither) → a choice between the two products. If the service can't be reached it still offers both,
 * and says the numbers will appear once it is live.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { motion } from "motion/react";
import { ArrowRight, CloudOff, PenLine, SquareTerminal } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { brand } from "@/lib/brand";
import { DashboardProvider, useDash, userLabel } from "@/components/dashboard/context";
import { EASE, Pill } from "@/components/dashboard/ui";
import { PLAN_LABEL } from "@/components/dashboard/data";
import { appPlanFor } from "@/lib/plans";

export function AccountHome() {
  return (
    <DashboardProvider>
      <Chooser />
    </DashboardProvider>
  );
}

function Chooser() {
  const router = useRouter();
  const { workspace, workspaceError, user, signOut } = useDash();
  const app = workspace?.app_plan && workspace.app_plan !== "none" ? workspace.app_plan : null;
  const api = workspace && workspace.plan !== "none" ? workspace.plan : null;
  // No plan yet but the free try (one 300-word rewrite) is waiting: start in the editor, not on a choice of plans.
  const trialFirst = !!workspace && !app && !api && !!workspace.trial?.eligible;
  const decided = !!workspace && (!!app !== !!api || trialFirst);

  useEffect(() => {
    if (!workspace) return;
    if ((app && !api) || trialFirst) router.replace("/app");
    else if (api && !app) router.replace("/dashboard");
  }, [workspace, app, api, trialFirst, router]);

  if ((!workspace && !workspaceError) || decided) {
    return (
      <div className="grid min-h-dvh place-items-center bg-[#fbfbfd]" aria-busy="true">
        <div className="flex flex-col items-center gap-3 text-[13px] text-muted">
          <span className="size-6 animate-spin rounded-full border-2 border-line border-t-accent" />
          Opening your account…
        </div>
      </div>
    );
  }
  const offline = !!workspaceError && (workspaceError.code === "network_error" || workspaceError.status >= 500);
  const me = userLabel(user);
  const cards = [
    { href: "/app", icon: PenLine, title: "Web app", desc: "Paste a draft, rewrite it so it reads like you, check it for AI signals, and copy it out. Fact-checked every time.",
      badge: app ? `${appPlanFor(app)?.name ?? "Plan"} plan` : "No plan yet", has: !!app, cta: app ? "Open the web app" : "See web app plans", go: app ? "/app" : "/app/billing#plans" },
    { href: "/dashboard", icon: SquareTerminal, title: "API console", desc: "Keys, request logs, usage and webhooks for Rewrite and Detect over REST, for pipelines and products.",
      badge: api ? PLAN_LABEL[api] : "No plan yet", has: !!api, cta: api ? "Open the API console" : "See API plans", go: api ? "/dashboard" : "/dashboard/billing#plans" },
  ];
  return (
    <div className="min-h-dvh bg-[#fbfbfd]">
      <header className="flex h-14 items-center justify-between px-5 sm:px-8">
        <Logo />
        <button type="button" onClick={() => void signOut()} className="text-[13px] font-medium text-muted hover:text-ink">Sign out</button>
      </header>
      <main className="mx-auto w-full max-w-[880px] px-4 pb-16 pt-10 sm:px-6 sm:pt-16">
        <p className="text-[13px] text-muted">Signed in as {me.email}</p>
        <h1 className="mt-1 font-display text-[30px] font-semibold tracking-[-0.03em] text-ink sm:text-[36px]">Where to, {me.first}?</h1>
        <p className="mt-2 max-w-[560px] text-[15px] leading-relaxed text-muted">{app && api ? "You have both products. Pick one; you can switch any time from the sidebar." : `${brand.name} has two products, each with its own plans. Your account works with both.`}</p>
        {offline && (
          <p className="mt-5 flex items-start gap-2 rounded-2xl bg-[#f5f6fa] p-4 text-[13px] leading-relaxed text-muted ring-1 ring-inset ring-black/[.06]">
            <CloudOff className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
            <span><b className="font-medium text-ink">The {brand.name} service isn&apos;t live yet.</b> Your plans and words show up here once it is; nothing has been charged.</span>
          </p>
        )}
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {cards.map((c, i) => {
            const Icon = c.icon;
            return (
              <motion.div key={c.title} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, delay: i * 0.08, ease: EASE }}>
                <Link href={c.go} className="group flex h-full flex-col rounded-[24px] bg-white p-6 shadow-[var(--shadow-card)] hairline transition-shadow hover:shadow-[var(--shadow-float)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                  <div className="flex items-center justify-between gap-3">
                    <span className="grid size-11 place-items-center rounded-2xl bg-accent-soft text-accent"><Icon className="size-5" strokeWidth={1.75} /></span>
                    {!offline && <Pill tone={c.has ? "accent" : "neutral"}>{c.badge}</Pill>}
                  </div>
                  <p className="mt-4 text-[18px] font-semibold tracking-[-0.01em] text-ink">{c.title}</p>
                  <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{c.desc}</p>
                  <span className="mt-6 inline-flex items-center gap-1.5 text-[14px] font-medium text-accent">{offline ? `Open the ${c.title === "Web app" ? "web app" : "API console"}` : c.cta}<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} /></span>
                </Link>
              </motion.div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
