"use client";
/** Building blocks for the sign-in screens (split screen). No password inputs: sign-in is OAuth or an email link. */
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, ArrowLeft, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/cn";

export const EASE = [0.22, 1, 0.36, 1] as const;
export const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

type Variant = "outline" | "primary";
const variants: Record<Variant, string> = {
  outline: "bg-white text-ink shadow-[inset_0_0_0_1px_var(--line),0_1px_2px_rgba(11,27,63,.05)] hover:bg-bg-subtle hover:shadow-[inset_0_0_0_1px_var(--line-strong),0_1px_2px_rgba(11,27,63,.05)]",
  primary: "bg-accent text-white hover:bg-accent-ink",
};

/**
 * Full-width sign-in button. `blocked` keeps it focusable and clickable (so the click can explain why) but shows it
 * as unavailable, e.g. until the signup terms box is ticked.
 */
export function AuthButton({
  variant = "outline", icon, loading = false, loadingLabel, blocked = false, className, children, ...rest
}: {
  variant?: Variant; icon?: React.ReactNode; loading?: boolean; loadingLabel?: string; blocked?: boolean;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <motion.button
      whileTap={rest.disabled || blocked ? undefined : { scale: 0.985 }}
      type="button"
      aria-busy={loading || undefined}
      aria-disabled={blocked || undefined}
      className={cn(
        "relative inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-xl px-4 text-[15px] font-medium transition-[background-color,box-shadow,opacity] duration-200",
        variants[variant], focusRing,
        "disabled:cursor-not-allowed disabled:opacity-60",
        blocked && "cursor-not-allowed opacity-45",
        className,
      )}
      {...(rest as React.ComponentProps<typeof motion.button>)}
    >
      <span className="grid size-5 place-items-center" aria-hidden>
        {loading ? <LoaderCircle className="size-[18px] animate-spin" /> : icon}
      </span>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={loading ? "l" : "t"} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.16 }}>
          {loading && loadingLabel ? loadingLabel : children}
        </motion.span>
      </AnimatePresence>
      {/* keeps the label optically centred against the icon */}
      <span className="size-5" aria-hidden />
    </motion.button>
  );
}

export function Divider({ children = "or" }: { children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-1 text-[12.5px] text-muted" role="separator">
      <span className="h-px flex-1 bg-line" />
      {children}
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

export const inputCls = (error?: boolean) =>
  cn(
    "h-12 w-full rounded-xl bg-white px-3.5 text-[16px] text-ink placeholder:text-muted/60 outline-none transition-shadow duration-200 sm:text-[15px]",
    "shadow-[inset_0_0_0_1px_var(--line)] hover:shadow-[inset_0_0_0_1px_var(--line-strong)] focus:shadow-[inset_0_0_0_1px_var(--accent),0_0_0_4px_rgba(43,91,255,.14)]",
    "disabled:bg-bg-subtle disabled:text-muted",
    error && "shadow-[inset_0_0_0_1px_var(--ai)] hover:shadow-[inset_0_0_0_1px_var(--ai)] focus:shadow-[inset_0_0_0_1px_var(--ai),0_0_0_4px_rgba(194,65,12,.12)]",
  );

export function Field({ id, label, error, hint, children }: {
  id: string; label: string; error?: string; hint?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-ink-2">{label}</label>
      {children}
      {hint && !error && <div className="pt-1.5 text-[12px] text-muted">{hint}</div>}
      <FieldError id={`${id}-err`} error={error} />
    </div>
  );
}

export function FieldError({ id, error }: { id: string; error?: string }) {
  return (
    <AnimatePresence initial={false}>
      {error && (
        <motion.p id={id} role="alert" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.2, ease: EASE }}
          className="flex items-start gap-1.5 overflow-hidden pt-1.5 text-[12.5px] text-[#B03A0B]">
          <AlertCircle className="mt-px size-3.5 shrink-0" strokeWidth={2} aria-hidden />
          {error}
        </motion.p>
      )}
    </AnimatePresence>
  );
}

export function FormAlert({ children }: { children: React.ReactNode }) {
  return (
    <motion.div role="alert" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
      className="flex items-start gap-2.5 rounded-xl bg-[#FCEDE5] px-3.5 py-3 text-[13px] leading-snug text-[#8A2E08]">
      <AlertCircle className="mt-px size-4 shrink-0" strokeWidth={1.9} aria-hidden />
      <div className="min-w-0">{children}</div>
    </motion.div>
  );
}

export function TextButton({ className, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={cn("rounded text-[13.5px] font-medium text-accent underline-offset-4 transition-colors hover:text-accent-ink hover:underline disabled:opacity-50", focusRing, className)} {...rest}>
      {children}
    </button>
  );
}

export function BackButton({ children = "Back to all options", ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={cn("group mx-auto inline-flex items-center gap-1.5 rounded py-1 text-[13.5px] font-medium text-muted transition-colors hover:text-ink disabled:opacity-50", focusRing)} {...rest}>
      <ArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5" strokeWidth={2} aria-hidden />
      {children}
    </button>
  );
}

export const fade = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE } },
  exit: { opacity: 0, y: -6, transition: { duration: 0.18, ease: EASE } },
};
