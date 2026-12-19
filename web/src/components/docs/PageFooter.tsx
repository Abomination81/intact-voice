import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { brand } from "@/lib/brand";
import { neighbours } from "@/lib/docs/nav";
import { Feedback } from "./Feedback";

/** Feedback row, prev/next links and the small docs footer. */
export function PageFooter({ href }: { href: string }) {
  const { prev, next } = neighbours(href);
  const year = 2026;
  return (
    <footer className="mt-16">
      <Feedback />
      {(prev || next) && (
        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          {prev ? (
            <Link href={prev.href} className="group flex flex-col rounded-2xl border border-night-line px-5 py-4 transition-all duration-300 hover:border-white/15 hover:bg-white/[.02]">
              <span className="flex items-center gap-1.5 text-[12.5px] text-night-muted"><ArrowLeft className="size-3.5 transition-transform duration-300 group-hover:-translate-x-0.5" />Previous</span>
              <span className="mt-1 text-[15px] font-medium text-night-ink">{prev.title}</span>
            </Link>
          ) : <span className="hidden sm:block" />}
          {next && (
            <Link href={next.href} className="group flex flex-col items-end rounded-2xl border border-night-line px-5 py-4 text-right transition-all duration-300 hover:border-white/15 hover:bg-white/[.02]">
              <span className="flex items-center gap-1.5 text-[12.5px] text-night-muted">Next<ArrowRight className="size-3.5 transition-transform duration-300 group-hover:translate-x-0.5" /></span>
              <span className="mt-1 text-[15px] font-medium text-night-ink">{next.title}</span>
            </Link>
          )}
        </div>
      )}
      <div className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-night-line pt-6 text-[12.5px] text-night-muted">
        <span>© {year} {brand.name}. API in preview — behaviour shown here is the design target.</span>
        <span className="flex gap-4">
          <Link href="/status" className="hover:text-night-ink">Status</Link>
          <a href={`mailto:${brand.supportEmail}`} className="hover:text-night-ink">Support</a>
          <Link href="/" className="hover:text-night-ink">{brand.domain}</Link>
        </span>
      </div>
    </footer>
  );
}
