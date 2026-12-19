"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { mainNav } from "@/lib/nav";
import { cn } from "@/lib/cn";

/** Header: four plain links, Sign in, one Try it free button. On phones: the button stays, the links fold into a menu. */
export function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [mobile, setMobile] = useState(false);
  const path = usePathname();
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const active = (href: string) => path === href || path.startsWith(`${href}/`);

  return (
    <header className={cn("sticky top-0 z-50 transition-colors duration-300", scrolled || mobile ? "glass border-b border-line" : "border-b border-transparent bg-white")}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-[60] focus:rounded-full focus:bg-accent focus:px-4 focus:py-2 focus:text-white">Skip to content</a>
      <div className="container-x flex h-16 items-center justify-between gap-4">
        <Logo />
        <nav className="hidden items-center gap-8 md:flex" aria-label="Main">
          {mainNav.map((n) => (
            <Link key={n.href} href={n.href} aria-current={active(n.href) ? "page" : undefined}
              className={cn("text-[15px] transition-colors hover:text-ink", active(n.href) ? "font-medium text-ink" : "text-ink-2")}>{n.label}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-2 sm:gap-5">
          <Link href="/login" className="hidden text-[15px] text-ink-2 hover:text-ink md:inline">Sign in</Link>
          <Button href="/#try" size="sm">Try it free</Button>
          <button className="-mr-2 grid size-10 place-items-center md:hidden" onClick={() => setMobile(!mobile)} aria-label={mobile ? "Close menu" : "Open menu"} aria-expanded={mobile} aria-controls="mobile-menu">
            <span className="relative block h-3 w-5" aria-hidden>
              <span className={cn("absolute left-0 h-[1.5px] w-5 bg-ink transition-transform duration-300", mobile ? "top-1.5 rotate-45" : "top-0")} />
              <span className={cn("absolute left-0 h-[1.5px] w-5 bg-ink transition-transform duration-300", mobile ? "top-1.5 -rotate-45" : "top-3")} />
            </span>
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobile && (
          <motion.nav id="mobile-menu" aria-label="Main" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden md:hidden">
            <div className="container-x flex flex-col pt-2 pb-6">
              {[...mainNav, { label: "Sign in", href: "/login" }].map((n) => (
                <Link key={n.href} href={n.href} onClick={() => setMobile(false)} className="border-b border-line py-4 font-display text-[22px] font-bold tracking-[-0.02em] text-ink">{n.label}</Link>
              ))}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
