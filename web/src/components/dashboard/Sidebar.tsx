"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { BookOpen, Check, ChevronsUpDown, CreditCard, LogOut, Settings } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Meter } from "@/components/charts/Charts";
import { cn } from "@/lib/cn";
import { useDash, userLabel } from "./context";
import { PLAN_LABEL, fmt } from "./data";
import { dashNav } from "./nav";
import { ProductSwitcher } from "./ProductSwitcher";
import { WEB_APP_ON_SALE } from "@/lib/plans";
import { Popover, SPRING, Skeleton, menuItemCls } from "./ui";

export function SidebarContent({ instance, onNavigate }: { instance: "desktop" | "mobile"; onNavigate?: () => void }) {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/dashboard" ? pathname === href : pathname === href || pathname.startsWith(href + "/"));

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-14 shrink-0 items-center px-5">
        <Logo />
      </div>

      <div className="space-y-3 px-3 pt-1">
        <ProductSwitchIfUseful instance={instance} onNavigate={onNavigate} />
        <OrgSwitcher />
        <EnvToggle instance={instance} />
      </div>

      <nav aria-label="Dashboard" className="mt-4 min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {dashNav.map((g) => (
          <div key={g.group} className="mt-3 first:mt-0">
            <p className="px-3 pb-1.5 pt-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted/80">{g.group}</p>
            <ul className="space-y-0.5">
              {g.items.map((item) => {
                const active = isActive(item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link href={item.href} onClick={onNavigate} aria-current={active ? "page" : undefined}
                      className={cn("group relative flex h-9 items-center gap-3 rounded-xl px-3 text-[14px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent",
                        active ? "text-ink" : "text-ink-2/80 hover:bg-black/[.035] hover:text-ink")}>
                      {active && (
                        <motion.span layoutId={`nav-active-${instance}`} transition={SPRING}
                          className="absolute inset-0 rounded-xl bg-white shadow-[0_1px_2px_rgba(16,24,40,.06),0_2px_8px_-2px_rgba(16,24,40,.08)] ring-1 ring-black/[.04]" />
                      )}
                      <Icon className={cn("relative size-[17px] transition-colors", active ? "text-accent" : "text-muted group-hover:text-ink-2")} strokeWidth={1.75} />
                      <span className="relative">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        <div className="mt-3">
          <p className="px-3 pb-1.5 pt-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted/80">Resources</p>
          <Link href="/docs" className="flex h-9 items-center gap-3 rounded-xl px-3 text-[14px] font-medium text-ink-2/80 transition-colors hover:bg-black/[.035] hover:text-ink">
            <BookOpen className="size-[17px] text-muted" strokeWidth={1.75} />
            Docs
          </Link>
        </div>
      </nav>

      <CreditMini onNavigate={onNavigate} />
    </div>
  );
}

/** The web app link shows while the web app is on sale (the default), or for anyone who already has a web app plan. */
function ProductSwitchIfUseful({ instance, onNavigate }: { instance: string; onNavigate?: () => void }) {
  const { workspace } = useDash();
  if (!WEB_APP_ON_SALE && (!workspace?.app_plan || workspace.app_plan === "none")) return null;
  return <ProductSwitcher current="api" instance={`api-${instance}`} onNavigate={onNavigate} />;
}

function OrgSwitcher() {
  const { workspace, user, signOut } = useDash();
  const me = userLabel(user);
  const initials = (workspace?.name ?? "W").split(/\s+/).filter(Boolean).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  return (
    <Popover label="Workspace" align="start" className="w-[248px]"
      trigger={({ open, props }) => (
        <button type="button" {...props}
          className={cn("flex w-full items-center gap-2.5 rounded-2xl bg-white px-2.5 py-2 text-left hairline transition-shadow hover:shadow-[var(--shadow-card)] focus-visible:outline-2 focus-visible:outline-accent", open && "shadow-[var(--shadow-card)]")}>
          <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-ink text-[12px] font-semibold text-white">{initials}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13.5px] font-semibold text-ink">{workspace?.name ?? "Workspace"}</span>
            <span className="block truncate text-[12px] text-muted">{workspace ? `${PLAN_LABEL[workspace.plan]} plan` : "Loading…"}</span>
          </span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted" strokeWidth={1.75} />
        </button>
      )}>
      {(close) => (
        <div>
          <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">Workspace</p>
          <div className={menuItemCls}>
            <span className="grid size-5 place-items-center rounded-md bg-ink text-[9px] font-semibold text-white">{initials}</span>
            <span className="min-w-0 flex-1 truncate">{workspace?.name ?? "Workspace"}</span>
            <Check className="!text-accent" />
          </div>
          <p className="px-2.5 pb-1 text-[11.5px] text-muted">Signed in as {me.email}</p>
          <div className="my-1.5 h-px bg-line" />
          <Link href="/dashboard/settings" role="menuitem" className={menuItemCls} onClick={close}><Settings /> Workspace settings</Link>
          <Link href="/dashboard/billing" role="menuitem" className={menuItemCls} onClick={close}><CreditCard /> Plan and billing</Link>
          <button type="button" role="menuitem" className={menuItemCls} onClick={() => { close(); void signOut(); }}><LogOut /> Sign out</button>
        </div>
      )}
    </Popover>
  );
}

function EnvToggle({ instance }: { instance: string }) {
  const { env, setEnv, toast } = useDash();
  const opts = [
    { v: "live" as const, label: "Live", dot: "bg-human" },
    { v: "test" as const, label: "Test", dot: "bg-mixed" },
  ];
  return (
    <div role="radiogroup" aria-label="Environment" className="relative grid grid-cols-2 rounded-full bg-black/[.05] p-[3px]">
      {opts.map((o) => {
        const active = env === o.v;
        return (
          <button key={o.v} type="button" role="radio" aria-checked={active}
            onClick={() => { if (!active) { setEnv(o.v); toast(o.v === "test" ? "Test mode on" : "Live mode", { desc: o.v === "test" ? "Test keys never bill and use sandbox data." : "Showing production traffic.", tone: o.v === "test" ? "warn" : "success" }); } }}
            className={cn("relative h-8 rounded-full text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent", active ? "text-ink" : "text-muted hover:text-ink")}>
            {active && (
              <motion.span layoutId={`env-knob-${instance}`} transition={{ type: "spring", stiffness: 500, damping: 32 }}
                className={cn("absolute inset-0 rounded-full shadow-[0_1px_2px_rgba(0,0,0,.1),0_3px_10px_-3px_rgba(0,0,0,.15)]", o.v === "test" ? "bg-[#fff6e5] ring-1 ring-mixed/30" : "bg-white")} />
            )}
            <span className="relative inline-flex items-center gap-1.5">
              <span className={cn("size-1.5 rounded-full", o.dot, active && "animate-pulse-dot")} />
              {o.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function CreditMini({ onNavigate }: { onNavigate?: () => void }) {
  const { workspace } = useDash();
  const b = workspace?.balance;
  const total = b?.plan_words_total ?? 0;
  const used = b && total ? b.plan_words_used / total : 0;
  return (
    <div className="shrink-0 border-t border-line/80 p-3">
      <div className="rounded-2xl bg-white p-3.5 hairline">
        <div className="flex items-baseline justify-between">
          <p className="text-[12px] font-medium text-muted">Words left</p>
          {workspace && <p className="text-[11px] text-muted">{PLAN_LABEL[workspace.plan]}</p>}
        </div>
        {b ? (
          <p className="mt-0.5 font-display text-[20px] font-semibold tracking-[-0.02em] text-ink tabular-nums">{fmt.compact(b.plan_words)}</p>
        ) : <Skeleton className="mt-1.5 h-5 w-20" />}
        <Meter value={used} className="mt-2.5" color={used > 0.8 ? "var(--mixed)" : "var(--accent)"} />
        <div className="mt-2 flex items-center justify-between text-[11.5px] text-muted tabular-nums">
          <span>{workspace?.plan === "none" ? "No plan yet" : `${fmt.pct(used, 0)} of ${fmt.compact(total)} used`}</span>
          <Link href="/dashboard/billing" onClick={onNavigate} className="inline-flex items-center gap-0.5 font-medium text-accent hover:text-accent-ink">Billing</Link>
        </div>
      </div>
    </div>
  );
}
