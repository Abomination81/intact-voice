"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ChevronRight, LayoutDashboard, Menu, Search, X } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { tabs, tabFor, locate } from "@/lib/docs/nav";
import { Sidebar } from "./Sidebar";
import { SearchDialog, openSearch, type SearchEntry } from "./SearchDialog";
import { Kbd } from "./Blocks";
import { cn } from "@/lib/cn";

export function TopBar({ index }: { index: SearchEntry[] }) {
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const active = tabFor(pathname);
  const here = locate(pathname);
  // Drawer is "open for this path": navigating anywhere closes it without an effect.
  const [drawerFor, setDrawerFor] = useState<string | null>(null);
  const drawer = drawerFor === pathname;
  const closeDrawer = () => setDrawerFor(null);

  useEffect(() => {
    if (!drawer) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setDrawerFor(null); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [drawer]);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-night-line bg-night/80 backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex h-14 max-w-[1480px] items-center gap-3 px-4 sm:px-6 lg:h-16 lg:px-8">
          <div className="flex shrink-0 items-center gap-2.5">
            <Logo dark />
            <span aria-hidden className="h-5 w-px bg-white/12" />
            <Link href="/docs" className="text-[15px] font-medium text-night-muted transition-colors hover:text-night-ink">Docs</Link>
          </div>

          <button onClick={openSearch} aria-label="Search documentation"
            className="group mx-auto hidden h-9 w-full max-w-[400px] items-center gap-2.5 rounded-full bg-white/[.04] px-3.5 text-[14px] text-night-muted ring-1 ring-inset ring-white/10 transition-all duration-300 hover:bg-white/[.07] hover:text-night-ink hover:ring-white/15 focus-visible:outline-2 focus-visible:outline-accent md:flex">
            <Search className="size-4" strokeWidth={1.75} aria-hidden />
            <span className="flex-1 text-left">Search docs…</span>
            <span className="flex items-center gap-1"><Kbd>⌘</Kbd><Kbd>K</Kbd></span>
          </button>

          <div className="ml-auto flex items-center gap-1.5 md:ml-0">
            <button onClick={openSearch} aria-label="Search documentation" className="grid size-9 place-items-center rounded-full text-night-muted transition-colors hover:bg-white/[.06] hover:text-night-ink md:hidden">
              <Search className="size-[18px]" strokeWidth={1.75} />
            </button>
            <Link href="/dashboard" className="hidden h-9 items-center gap-2 rounded-full px-3.5 text-[14px] text-night-muted transition-colors hover:bg-white/[.05] hover:text-night-ink sm:inline-flex">
              <LayoutDashboard className="size-4" strokeWidth={1.75} aria-hidden />Dashboard
            </Link>
            <Link href="/signup" className="hidden h-9 items-center rounded-full bg-accent px-4 text-[14px] font-medium text-white transition-all duration-300 hover:bg-[#2a80ff] active:scale-[.98] sm:inline-flex">
              Get API key
            </Link>
          </div>
        </div>

        <nav aria-label="Docs sections" className="mx-auto flex h-11 max-w-[1480px] items-stretch gap-1 overflow-x-auto px-2 [scrollbar-width:none] sm:px-4 lg:h-12 lg:px-6">
          {tabs.map((t) => (
            <Link key={t.id} href={t.href} aria-current={t.id === active ? "page" : undefined}
              className={cn("relative flex shrink-0 items-center px-2.5 text-[14px] font-medium whitespace-nowrap transition-colors",
                t.id === active ? "text-night-ink" : "text-night-muted hover:text-night-ink")}>
              {t.label}
              {t.id === active && (
                <motion.span layoutId="docs-tab" aria-hidden transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 40 }}
                  className="absolute inset-x-2.5 -bottom-px h-[2px] rounded-full bg-[#5b9dff]" />
              )}
            </Link>
          ))}
        </nav>

        <div className="border-t border-night-line lg:hidden">
          <button onClick={() => setDrawerFor(pathname)} aria-expanded={drawer} aria-controls="docs-drawer"
            className="flex h-11 w-full items-center gap-2 px-4 text-left text-[14px] sm:px-6">
            <Menu className="size-[18px] shrink-0 text-night-muted" strokeWidth={1.75} aria-hidden />
            <span className="sr-only">Open navigation</span>
            {here ? (
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="shrink-0 text-night-muted">{here.group}</span>
                <ChevronRight className="size-3.5 shrink-0 text-night-muted/60" aria-hidden />
                <span className="truncate font-medium text-night-ink">{here.title}</span>
              </span>
            ) : <span className="text-night-muted">Navigation</span>}
          </button>
        </div>
      </header>

      <AnimatePresence>
        {drawer && (
          <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : 0.2 }}>
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={closeDrawer} aria-hidden />
            <motion.aside id="docs-drawer" role="dialog" aria-modal="true" aria-label="Documentation navigation"
              initial={reduce ? false : { x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 38 }}
              className="absolute inset-y-0 left-0 flex w-[min(320px,86vw)] flex-col border-r border-night-line bg-night-2 shadow-2xl">
              <div className="flex h-14 shrink-0 items-center justify-between border-b border-night-line px-4">
                <Logo dark />
                <button onClick={closeDrawer} autoFocus aria-label="Close navigation" className="grid size-9 place-items-center rounded-full text-night-muted hover:bg-white/[.06] hover:text-night-ink">
                  <X className="size-[18px]" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-4">
                <div className="mb-6 grid grid-cols-2 gap-1.5 px-1">
                  {tabs.map((t) => (
                    <Link key={t.id} href={t.href} onClick={closeDrawer}
                      className={cn("rounded-lg px-3 py-2 text-[13px] font-medium ring-1 ring-inset transition-colors",
                        t.id === active ? "bg-accent/[.12] text-[#8fbcff] ring-accent/25" : "text-night-muted ring-white/[.06] hover:text-night-ink")}>
                      {t.label}
                    </Link>
                  ))}
                </div>
                <Sidebar instance="drawer" onNavigate={closeDrawer} />
              </div>
              <div className="flex shrink-0 gap-2 border-t border-night-line p-3 sm:hidden">
                <Link href="/dashboard" className="flex h-10 flex-1 items-center justify-center rounded-full bg-white/[.06] text-[14px] text-night-ink ring-1 ring-inset ring-white/10">Dashboard</Link>
                <Link href="/signup" className="flex h-10 flex-1 items-center justify-center rounded-full bg-accent text-[14px] font-medium text-white">Get API key</Link>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <SearchDialog index={index} />
    </>
  );
}
