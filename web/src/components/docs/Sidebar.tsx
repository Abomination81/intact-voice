"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { sidebar, tabFor } from "@/lib/docs/nav";
import { MethodPill } from "./Blocks";
import { cn } from "@/lib/cn";

/** Grouped sidebar for the active tab. `instance` keeps desktop and drawer highlight animations separate. */
export function Sidebar({ instance = "desktop", onNavigate }: { instance?: string; onNavigate?: () => void }) {
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const groups = sidebar[tabFor(pathname)];

  return (
    <nav aria-label="Documentation" className="space-y-7 pb-10">
      {groups.map((grp) => (
        <div key={grp.title}>
          <p className="mb-2 px-3 text-[12px] font-semibold tracking-wide text-night-ink">{grp.title}</p>
          <ul className="space-y-px">
            {grp.items.map((item) => {
              const active = pathname === item.href;
              return (
                <li key={item.href}>
                  <Link href={item.href} onClick={onNavigate} aria-current={active ? "page" : undefined}
                    className={cn(
                      "group relative flex items-center gap-2.5 rounded-lg px-3 py-[7px] text-[14px] leading-snug transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent",
                      active ? "font-medium text-[#8fbcff]" : "text-night-muted hover:bg-white/[.035] hover:text-night-ink",
                    )}>
                    {active && (
                      <motion.span layoutId={`sb-active-${instance}`} aria-hidden
                        transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 42 }}
                        className="absolute inset-0 rounded-lg bg-accent/[.12] ring-1 ring-inset ring-accent/20" />
                    )}
                    {item.method ? (
                      <MethodPill method={item.method} size="xs" className="relative" />
                    ) : item.icon ? (
                      <item.icon className={cn("relative size-4 shrink-0 transition-colors", active ? "text-[#8fbcff]" : "text-night-muted/80 group-hover:text-night-ink")} strokeWidth={1.75} aria-hidden />
                    ) : null}
                    <span className="relative min-w-0 truncate">{item.title}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
