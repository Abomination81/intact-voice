"use client";
/** Two-way switcher between the web app (/app) and the API console (/dashboard), at the top of both sidebars. */
import Link from "next/link";
import { motion } from "motion/react";
import { PenLine, SquareTerminal } from "lucide-react";
import { cn } from "@/lib/cn";
import { SPRING } from "./ui";

const PRODUCTS = [
  { id: "app", href: "/app", label: "Web app", icon: PenLine },
  { id: "api", href: "/dashboard", label: "API console", icon: SquareTerminal },
] as const;

export function ProductSwitcher({ current, instance, onNavigate }: { current: "app" | "api"; instance: string; onNavigate?: () => void }) {
  return (
    <nav aria-label="Switch product" className="relative grid grid-cols-2 rounded-2xl bg-black/[.05] p-[3px]">
      {PRODUCTS.map((p) => {
        const active = p.id === current;
        const Icon = p.icon;
        return (
          <Link key={p.id} href={p.href} onClick={onNavigate} aria-current={active ? "page" : undefined}
            className={cn("relative flex h-9 items-center justify-center gap-1.5 rounded-[13px] text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent",
              active ? "text-ink" : "text-muted hover:text-ink")}>
            {active && (
              <motion.span layoutId={`product-${instance}`} transition={SPRING}
                className="absolute inset-0 rounded-[13px] bg-white shadow-[0_1px_2px_rgba(0,0,0,.08),0_3px_10px_-3px_rgba(0,0,0,.12)]" />
            )}
            <Icon className={cn("relative size-[15px]", active ? "text-accent" : "")} strokeWidth={1.75} />
            <span className="relative">{p.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
