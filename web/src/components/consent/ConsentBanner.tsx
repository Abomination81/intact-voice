"use client";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Cookie } from "lucide-react";

const btn =
  "inline-flex h-9 min-w-0 flex-1 items-center justify-center rounded-full bg-white px-2 text-[13px] font-medium whitespace-nowrap text-ink ring-1 ring-black/[.12] transition-colors hover:bg-bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:h-10 sm:flex-none sm:min-w-[118px] sm:px-4 sm:text-[13.5px]";

/**
 * Bottom banner. Three equally weighted choices; nothing is pre-selected and nothing loads until one is made.
 * On phones it is a slim card (small type, buttons in one row) so it covers well under a quarter of a 390x844 screen.
 */
export function ConsentBanner({ open, gpc, onAccept, onReject, onCustomize }: {
  open: boolean; gpc: boolean; onAccept: () => void; onReject: () => void; onCustomize: () => void;
}) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence>
      {open && (
        <motion.section role="region" aria-label="Cookie choices"
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? { opacity: 0 } : { opacity: 0, y: 16 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-x-2 bottom-2 z-[60] mx-auto max-w-[920px] sm:inset-x-5 sm:bottom-5">
          <div className="glass flex flex-col gap-2.5 rounded-[18px] p-3 shadow-[var(--shadow-float)] ring-1 ring-black/[.07] sm:gap-4 sm:rounded-[22px] sm:p-5 md:flex-row md:items-center md:gap-6">
            <div className="flex min-w-0 flex-1 gap-3.5">
              <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent sm:grid">
                <Cookie className="size-5" strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <p className="hidden text-[14.5px] font-semibold text-ink sm:block">Cookies on our marketing pages</p>
                <p className="text-[12px] leading-snug text-muted sm:mt-1 sm:text-[13px] sm:leading-relaxed">
                  <b className="font-semibold text-ink sm:hidden">Cookies. </b>
                  With your OK, analytics and advertising tags measure visits and ad results here. They never load inside the app and never see your text.{" "}
                  <Link href="/legal/cookies" className="text-ink-2 underline underline-offset-2 hover:text-ink">Cookie policy</Link>
                </p>
                {gpc && (
                  <p className="mt-1 text-[11.5px] leading-snug text-ink-2 sm:mt-1.5 sm:text-[12.5px] sm:leading-relaxed">
                    Your browser sends Global Privacy Control, so advertising stays off, even with &ldquo;Accept all&rdquo;, unless you switch it on under Customize.
                  </p>
                )}
              </div>
            </div>
            <div className="flex shrink-0 gap-1.5 sm:gap-2">
              <button type="button" className={btn} onClick={onAccept}>Accept all</button>
              <button type="button" className={btn} onClick={onReject}>Reject all</button>
              <button type="button" className={btn} onClick={onCustomize}>Customize</button>
            </div>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
