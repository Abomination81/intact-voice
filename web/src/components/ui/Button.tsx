import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "accent" | "secondary" | "ghost" | "night";
const styles: Record<Variant, string> = {
  // One filled button per screen, always blue. "accent" is kept as an alias.
  primary: "bg-accent text-white hover:bg-accent-ink",
  accent: "bg-accent text-white hover:bg-accent-ink",
  secondary: "bg-white text-ink hairline hover:bg-bg-subtle",
  ghost: "text-ink hover:bg-black/5",
  night: "bg-white text-ink hover:bg-white/90",
};

export function Button({
  href, children, variant = "primary", size = "md", arrow = false, className, ...rest
}: {
  href?: string; children: React.ReactNode; variant?: Variant; size?: "sm" | "md" | "lg"; arrow?: boolean; className?: string;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const cls = cn(
    "group inline-flex items-center justify-center gap-2 rounded-full font-medium transition-all duration-300 ease-[var(--ease-apple)] active:scale-[.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
    size === "sm" && "h-9 px-4 text-[14px]",
    size === "md" && "h-11 px-5 text-[15px]",
    size === "lg" && "h-[52px] px-7 text-[16px]",
    styles[variant], className,
  );
  const inner = (
    <>
      {children}
      {arrow && <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-0.5" />}
    </>
  );
  return href ? <Link href={href} className={cls}>{inner}</Link> : <button className={cls} {...rest}>{inner}</button>;
}
