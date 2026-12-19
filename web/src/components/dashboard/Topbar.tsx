"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Activity, BookOpen, Braces, ChevronRight, CircleHelp, CreditCard, LifeBuoy, LogOut, Menu, Search, Settings } from "lucide-react";
import { brand } from "@/lib/brand";
import { useDash, userLabel } from "./context";
import { PLAN_LABEL } from "./data";
import { labelFor } from "./nav";
import { IconBtn, Kbd, Pill, Popover, menuItemCls } from "./ui";

export function Topbar() {
  const pathname = usePathname();
  const { setNavOpen, setCommandOpen, user, workspace, env, signOut } = useDash();
  const page = labelFor(pathname);
  const me = userLabel(user);

  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-[#fbfbfd]/80 backdrop-blur-xl backdrop-saturate-150">
      <div className="flex h-14 items-center gap-2 px-3 sm:px-6 lg:px-8">
        <IconBtn label="Open navigation" className="lg:hidden" onClick={() => setNavOpen(true)}><Menu strokeWidth={1.75} /></IconBtn>

        <nav aria-label="Breadcrumb" className="flex min-w-0 flex-1 items-center gap-1.5 text-[13.5px]">
          <span className="hidden truncate text-muted md:inline">{workspace?.name ?? "Workspace"}</span>
          <ChevronRight className="hidden size-3.5 shrink-0 text-line-strong md:block" />
          <span className="hidden truncate text-muted sm:inline">{env === "test" ? "Test mode" : "Live"}</span>
          <ChevronRight className="hidden size-3.5 shrink-0 text-line-strong sm:block" />
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={page} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }}
              aria-current="page" className="truncate font-medium text-ink">
              {page}
            </motion.span>
          </AnimatePresence>
        </nav>

        {workspace && <Pill tone={workspace.plan === "none" ? "neutral" : "accent"} className="shrink-0 max-sm:hidden">{PLAN_LABEL[workspace.plan]}</Pill>}

        <button type="button" onClick={() => setCommandOpen(true)} aria-label="Search and jump to (Command K)"
          className="inline-flex h-8 items-center gap-2 rounded-full bg-white pl-2.5 pr-1.5 text-[13px] text-muted hairline transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-accent max-sm:w-8 max-sm:justify-center max-sm:px-0">
          <Search className="size-[15px]" strokeWidth={1.75} />
          <span className="hidden lg:inline">Search…</span>
          <span className="hidden items-center gap-0.5 sm:inline-flex"><Kbd>⌘</Kbd><Kbd>K</Kbd></span>
        </button>

        <Popover label="Help" align="end"
          trigger={({ props }) => <IconBtn label="Help" {...props}><CircleHelp strokeWidth={1.75} /></IconBtn>}>
          {(close) => (
            <div>
              <Link href="/docs" role="menuitem" className={menuItemCls} onClick={close}><BookOpen /> Documentation</Link>
              <Link href="/docs/api/rewrite" role="menuitem" className={menuItemCls} onClick={close}><Braces /> API reference</Link>
              <Link href="/status" role="menuitem" className={menuItemCls} onClick={close}><Activity /> Status <span className="ml-auto size-2 rounded-full bg-human" /></Link>
              <div className="my-1.5 h-px bg-line" />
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
              <Link href="/dashboard/settings" role="menuitem" className={menuItemCls} onClick={close}><Settings /> Workspace settings</Link>
              <Link href="/dashboard/billing" role="menuitem" className={menuItemCls} onClick={close}><CreditCard /> Plan and billing</Link>
              <button type="button" role="menuitem" className={menuItemCls} onClick={() => { close(); setCommandOpen(true); }}>
                <Search /> Command menu <span className="ml-auto inline-flex gap-0.5"><Kbd>⌘</Kbd><Kbd>K</Kbd></span>
              </button>
              <div className="my-1 h-px bg-line" />
              <button type="button" role="menuitem" className={menuItemCls} onClick={() => { close(); void signOut(); }}><LogOut /> Sign out</button>
            </div>
          )}
        </Popover>
      </div>
    </header>
  );
}
