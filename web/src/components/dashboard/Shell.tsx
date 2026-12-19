"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import { FlaskConical } from "lucide-react";
import { CommandMenu } from "./CommandMenu";
import { DashboardProvider, useDash } from "./context";
import { SidebarContent } from "./Sidebar";
import { Topbar } from "./Topbar";
import { Drawer, EASE } from "./ui";

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <DashboardProvider>
      <Frame>{children}</Frame>
    </DashboardProvider>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  const { navOpen, setNavOpen, env, setEnv } = useDash();
  const pathname = usePathname();
  const reduce = useReducedMotion();

  return (
    <div className="min-h-dvh bg-[#fbfbfd]">
      <a href="#dash-main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[100] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-[13px] focus:text-white">
        Skip to content
      </a>

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] border-r border-line/80 bg-[#f5f5f7]/70 lg:block">
        <SidebarContent instance="desktop" />
      </aside>

      <Drawer open={navOpen} onClose={() => setNavOpen(false)} side="left" width="max-w-[288px]">
        <SidebarContent instance="mobile" onNavigate={() => setNavOpen(false)} />
      </Drawer>

      <div className="flex min-h-dvh min-w-0 flex-col lg:pl-[264px]">
        <AnimatePresence initial={false}>
          {env === "test" && (
            <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} transition={{ duration: 0.35, ease: EASE }} className="overflow-hidden">
              <div className="flex items-center justify-center gap-2 bg-[#fff6e5] px-4 py-1.5 text-[12.5px] font-medium text-[#9a6200]">
                <FlaskConical className="size-3.5" strokeWidth={2} />
                <span>Test mode: test keys never bill. Data shown is sandbox traffic.</span>
                <button type="button" onClick={() => setEnv("live")} className="ml-1 rounded-full px-2 py-0.5 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-accent">Exit</button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <Topbar />
        <main id="dash-main" className="mx-auto w-full min-w-0 max-w-[1320px] flex-1 px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
          <motion.div key={pathname} initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE }}>
            {children}
          </motion.div>
        </main>
      </div>
      <CommandMenu />
    </div>
  );
}
