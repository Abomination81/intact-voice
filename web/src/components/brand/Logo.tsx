import Link from "next/link";
import { brand } from "@/lib/brand";
import { cn } from "@/lib/cn";

const WAVE = "M2 32 C6 20 10 20 14 32 C18 44 22 44 26 32 C30 20 34 20 38 32 C42 44 46 44 50 32 C54 20 58 20 62 32";

/**
 * IntactVoice mark (intactvoice-brand-assets/mark.svg): a voice wave passing through a rounded tile.
 * `reversed` swaps to the white-on-navy version for dark surfaces.
 */
export function LogoMark({ className, reversed = false }: { className?: string; reversed?: boolean }) {
  const fg = reversed ? "#FFFFFF" : "#2B5BFF";
  const cut = reversed ? "#0B1B3F" : "#FFFFFF";
  return (
    <svg viewBox="0 0 64 64" className={cn("size-8", className)} aria-hidden>
      <path className="iv-wave" d={WAVE} fill="none" stroke={fg} strokeWidth="4.5" strokeLinecap="round" />
      <rect x="14" y="14" width="36" height="36" rx="10" fill={fg} />
      <svg x="14" y="14" width="36" height="36" viewBox="14 14 36 36">
        <path className="iv-wave" d={WAVE} fill="none" stroke={cut} strokeWidth="4.5" />
      </svg>
    </svg>
  );
}

/** App-icon version (intactvoice-brand-assets/icon.svg) for tight spaces like favicons and avatars. */
export function LogoIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("size-8", className)} aria-hidden>
      <clipPath id="iv-icon-clip"><rect width="64" height="64" rx="14.4" /></clipPath>
      <g clipPath="url(#iv-icon-clip)">
        <rect width="64" height="64" fill="#2B5BFF" />
        <path d="M-8 32 C-2.7 17 2.7 17 8 32 C13.3 47 18.7 47 24 32 C29.3 17 34.7 17 40 32 C45.3 47 50.7 47 56 32 C61.3 17 66.7 17 72 32" fill="none" stroke="#FFFFFF" strokeWidth="6" />
      </g>
    </svg>
  );
}

export function Logo({ dark = false, className }: { dark?: boolean; className?: string }) {
  return (
    <Link href="/" className={cn("iv-logo group inline-flex items-center gap-2", className)} aria-label={`${brand.name} home`}>
      <LogoMark reversed={dark} className="size-[30px]" />
      <span className={cn("font-display text-[19px] leading-none font-extrabold tracking-[-0.035em]", dark ? "text-white" : "text-ink")}>
        {brand.name}
      </span>
    </Link>
  );
}
