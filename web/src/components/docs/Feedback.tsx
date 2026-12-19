"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Pencil, ThumbsDown, ThumbsUp } from "lucide-react";
import { cn } from "@/lib/cn";

/** "Was this page helpful?" — placeholder: the vote stays in component state and is not sent anywhere. */
export function Feedback() {
  const [vote, setVote] = useState<"yes" | "no" | null>(null);
  const btn = "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] ring-1 ring-inset transition-all duration-200 active:scale-[.97]";
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-h-8 items-center gap-3">
        <AnimatePresence mode="wait" initial={false}>
          {vote ? (
            <motion.p key="thanks" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-2 text-[13.5px] text-night-muted" role="status">
              <Check className="size-4 text-[#4ad08a]" /> {vote === "yes" ? "Thanks for the feedback." : "Thanks — we’ll use this to improve the page."}
            </motion.p>
          ) : (
            <motion.div key="ask" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, y: -4 }} className="flex items-center gap-3">
              <span className="text-[13.5px] text-night-muted">Was this page helpful?</span>
              <button onClick={() => setVote("yes")} className={cn(btn, "text-night-muted ring-white/10 hover:bg-white/[.05] hover:text-night-ink")}><ThumbsUp className="size-3.5" />Yes</button>
              <button onClick={() => setVote("no")} className={cn(btn, "text-night-muted ring-white/10 hover:bg-white/[.05] hover:text-night-ink")}><ThumbsDown className="size-3.5" />No</button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <a href="#" onClick={(e) => e.preventDefault()} title="Placeholder — the docs repository isn't public yet"
        className="inline-flex items-center gap-1.5 text-[13px] text-night-muted transition-colors hover:text-night-ink">
        <Pencil className="size-3.5" strokeWidth={1.75} />Suggest edits
      </a>
    </div>
  );
}
