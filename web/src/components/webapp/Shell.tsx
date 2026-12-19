"use client";
/** The web app's frame: light sidebar + top bar, matching the API console; the product switcher sits at the top. */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { LucideIcon } from "lucide-react";
import { ArrowUpRight, AudioLines, ChartColumnStacked, ChevronRight, CircleHelp, CreditCard, LifeBuoy, ListChecks, LogOut, Menu, PenLine, Settings, ShieldCheck, SquareTerminal, User } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { brand } from "@/lib/brand";
import { clearCheckoutReturn, markCheckoutReturn, purchaseActivated, purchaseValue, readCheckoutReturn } from "@/lib/analytics-events";
import { billingChoice, isAppPlan, paidPlan } from "@/lib/auth-flow";
import { cn } from "@/lib/cn";
import { trackEvent } from "@/lib/consent";
import { appPlans, price, type Billing } from "@/lib/plans";
import { DashboardProvider, useDash, userLabel } from "@/components/dashboard/context";
import { ProductSwitcher } from "@/components/dashboard/ProductSwitcher";
import { Drawer, EASE, IconBtn, Pill, Popover, SPRING, menuItemCls } from "@/components/dashboard/ui";
import { AppProvider, useApp } from "./context";
import { useAllowance } from "./allowance";
import { SandboxBanner, WordsMeter } from "./parts";

type NavItem = { href: string; label: string; icon: LucideIcon };
const NAV: { group: string; items: NavItem[] }[] = [
  { group: "Write", items: [
    { href: "/app", label: "Editor", icon: PenLine },
    { href: "/app/activity", label: "Activity", icon: ListChecks },
    { href: "/app/voices", label: "Voices", icon: AudioLines },
  ] },
  { group: "Account", items: [
    { href: "/app/usage", label: "Usage", icon: ChartColumnStacked },
    { href: "/app/billing", label: "Billing", icon: CreditCard },
    { href: "/app/settings", label: "Settings", icon: Settings },
  ] },
];
const FLAT = NAV.flatMap((g) => g.items);
const isActive = (pathname: string, href: string) => (href === "/app" ? pathname === href : pathname === href || pathname.startsWith(href + "/"));

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <DashboardProvider>
      <AppProvider>
        <Frame>{children}</Frame>
      </AppProvider>
    </DashboardProvider>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  const { navOpen, setNavOpen, toast } = useDash();
  const { account, conn, refreshAccount } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const reduce = useReducedMotion();

  // Arrived from signup or the pricing page with a web app plan: confirm it on Billing (price, renewal, consent),
  // unless this account already has that plan, in which case stay in the editor.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const plan = paidPlan(q.get("plan"));
    if (!isAppPlan(plan) || pathname.startsWith("/app/billing")) return;
    if (conn === "loading") return; // wait for the account before deciding
    if (account?.subscribed && account.plan === plan) { router.replace(pathname); return; }
    router.replace(`/app/billing?plan=${plan}&billing=${billingChoice(q.get("billing"))}#plans`);
  }, [pathname, router, account, conn]);

  // Back from checkout: Stripe returns web app customers to the editor. The webhook may land a few seconds after the
  // redirect, so refresh the account until the plan shows as active (up to ~30 s), then clean the URL.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("checkout") !== "success" || pathname.startsWith("/app/billing")) return;
    toast("Payment received", { desc: "Your plan is being activated. Paste a draft to start as soon as your words appear." });
    // Remember this return (and the plan held on arrival) so `purchase` is counted once when the plan shows as active.
    markCheckoutReturn({ product: "app", plan: account?.plan ?? null, billing: account?.billing ?? null });
    router.replace(pathname);
    let tries = 0;
    const timer = setInterval(() => {
      tries += 1;
      void refreshAccount();
      if (tries >= 10) clearInterval(timer);
    }, 3000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The plan is active after a checkout return: count the purchase once (the marker is cleared before sending, so a
  // repeated effect can't send it twice). Tags never run in /app, so trackEvent parks it (with consent on file) and
  // ConsentProvider sends it on the next marketing page. Value = what was charged: 12 months up front on annual.
  useEffect(() => {
    if (!account) return;
    const marker = readCheckoutReturn("app");
    if (!marker || !purchaseActivated(marker, { plan: account.plan, billing: account.billing, active: account.subscribed })) return;
    clearCheckoutReturn();
    const plan = appPlans.find((p) => p.id === account.plan);
    const per: Billing = account.billing ?? "monthly";
    if (plan) trackEvent("purchase", { plan: `app-${plan.id}`, billing: per, value: purchaseValue(price(plan, per), per), currency: "USD" });
  }, [account]);

  return (
    <div className="min-h-dvh bg-[#fbfbfd]">
      <a href="#app-main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[100] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-[13px] focus:text-white">Skip to content</a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[256px] border-r border-line/80 bg-[#F5F7FC]/70 lg:block">
        <SidebarContent instance="desktop" />
      </aside>
      <Drawer open={navOpen} onClose={() => setNavOpen(false)} side="left" width="max-w-[288px]">
        <SidebarContent instance="mobile" onNavigate={() => setNavOpen(false)} />
      </Drawer>
      <div className="flex min-h-dvh min-w-0 flex-col lg:pl-[256px]">
        <SandboxBanner />
        <Topbar />
        <main id="app-main" className="mx-auto w-full min-w-0 max-w-[1240px] flex-1 px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
          <motion.div key={pathname} initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE }}>
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
}

function SidebarContent({ instance, onNavigate }: { instance: "desktop" | "mobile"; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-14 shrink-0 items-center gap-2.5 px-5">
        <Logo />
        <span className="rounded-full bg-black/[.05] px-2 py-0.5 text-[11px] font-medium text-ink-2">Web app</span>
      </div>
      <div className="px-3 pt-1">
        <ProductSwitcher current="app" instance={`app-${instance}`} onNavigate={onNavigate} />
      </div>
      <nav aria-label="Web app" className="mt-4 min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {NAV.map((g) => (
          <div key={g.group} className="mt-3 first:mt-0">
            <p className="px-3 pb-1.5 pt-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted/80">{g.group}</p>
            <ul className="space-y-0.5">
              {g.items.map((item) => {
                const active = isActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link href={item.href} onClick={onNavigate} aria-current={active ? "page" : undefined}
                      className={cn("group relative flex h-9 items-center gap-3 rounded-xl px-3 text-[14px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent",
                        active ? "text-ink" : "text-ink-2/80 hover:bg-black/[.035] hover:text-ink")}>
                      {active && <motion.span layoutId={`app-nav-${instance}`} transition={SPRING} className="absolute inset-0 rounded-xl bg-white shadow-[0_1px_2px_rgba(11,27,63,.06),0_2px_8px_-2px_rgba(11,27,63,.08)] ring-1 ring-black/[.04]" />}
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
          <p className="px-3 pb-1.5 pt-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted/80">Help</p>
          <Link href="/legal/acceptable-use" onClick={onNavigate} className="flex h-9 items-center gap-3 rounded-xl px-3 text-[14px] font-medium text-ink-2/80 transition-colors hover:bg-black/[.035] hover:text-ink">
            <ShieldCheck className="size-[17px] text-muted" strokeWidth={1.75} />Acceptable use
          </Link>
          <a href={`mailto:${brand.supportEmail}`} className="flex h-9 items-center gap-3 rounded-xl px-3 text-[14px] font-medium text-ink-2/80 transition-colors hover:bg-black/[.035] hover:text-ink">
            <LifeBuoy className="size-[17px] text-muted" strokeWidth={1.75} />Contact support
          </a>
        </div>
      </nav>
      <div className="shrink-0 border-t border-line/80 p-3">
        <div className="rounded-2xl bg-white p-3.5 hairline">
          <WordsMeter compact onNavigate={onNavigate} />
        </div>
      </div>
    </div>
  );
}

function PlanBadge() {
  const { conn } = useApp();
  const a = useAllowance();
  if (conn === "offline") return <Pill className="shrink-0 max-sm:hidden">Service not live yet</Pill>;
  if (!a) return null;
  return <Pill tone={a.hasPlan ? "accent" : "neutral"} className="shrink-0 max-md:hidden">{a.hasPlan ? `${a.plan?.name ?? a.account.name}${a.account.billing ? ` · ${a.account.billing}` : ""}` : a.onTrial ? "Free try" : "No web app plan"}</Pill>;
}

function Topbar() {
  const pathname = usePathname();
  const { setNavOpen, user, signOut } = useDash();
  const me = userLabel(user);
  const page = [...FLAT].sort((a, b) => b.href.length - a.href.length).find((i) => isActive(pathname, i.href))?.label ?? "Editor";
  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-[#fbfbfd]/80 backdrop-blur-xl backdrop-saturate-150">
      <div className="flex h-14 items-center gap-2 px-3 sm:px-6 lg:px-8">
        <IconBtn label="Open navigation" className="lg:hidden" onClick={() => setNavOpen(true)}><Menu strokeWidth={1.75} /></IconBtn>
        <nav aria-label="Breadcrumb" className="flex min-w-0 flex-1 items-center gap-1.5 text-[13.5px]">
          <span className="hidden truncate text-muted sm:inline">Web app</span>
          <ChevronRight className="hidden size-3.5 shrink-0 text-line-strong sm:block" />
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={page} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }} aria-current="page" className="truncate font-medium text-ink">{page}</motion.span>
          </AnimatePresence>
        </nav>
        <PlanBadge />
        <Popover label="Help" align="end"
          trigger={({ props }) => <IconBtn label="Help" {...props}><CircleHelp strokeWidth={1.75} /></IconBtn>}>
          {(close) => (
            <div>
              <Link href="/legal/data" role="menuitem" className={menuItemCls} onClick={close}><ShieldCheck /> What happens to your text</Link>
              <Link href="/status" role="menuitem" className={menuItemCls} onClick={close}><ArrowUpRight /> Status</Link>
              <a href={`mailto:${brand.supportEmail}`} role="menuitem" className={menuItemCls} onClick={close}><LifeBuoy /> Contact support</a>
            </div>
          )}
        </Popover>
        <Popover label="Account" align="end" className="w-[240px]"
          trigger={({ props }) => (
            <button type="button" {...props} aria-label="Account menu"
              className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-[11.5px] font-semibold text-white ring-2 ring-white transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
              {me.initials}
            </button>
          )}>
          {(close) => (
            <div>
              <div className="px-2.5 pb-2 pt-1.5">
                <p className="truncate text-[13.5px] font-semibold text-ink">{me.name}</p>
                <p className="truncate text-[12.5px] text-muted">{me.email}</p>
              </div>
              <div className="my-1 h-px bg-line" />
              <Link href="/app/settings" role="menuitem" className={menuItemCls} onClick={close}><User /> Profile and sign-in</Link>
              <Link href="/app/billing" role="menuitem" className={menuItemCls} onClick={close}><CreditCard /> Billing</Link>
              <Link href="/dashboard" role="menuitem" className={menuItemCls} onClick={close}><SquareTerminal /> API console</Link>
              <div className="my-1 h-px bg-line" />
              <button type="button" role="menuitem" className={menuItemCls} onClick={() => { close(); void signOut(); }}><LogOut /> Sign out</button>
            </div>
          )}
        </Popover>
      </div>
    </header>
  );
}
