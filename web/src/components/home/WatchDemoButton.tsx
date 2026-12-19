"use client";
import { cn } from "@/lib/cn";
import { DEMO_PLAY_EVENT } from "./BeforeAfterCard";

/** Text link: scrolls to the hero example and replays it from the start. */
export function WatchDemoButton({ className, children = "Watch the demo ›" }: { className?: string; children?: React.ReactNode }) {
  return (
    <button type="button"
      onClick={() => {
        document.getElementById("demo")?.scrollIntoView({ behavior: "smooth", block: "center" });
        window.dispatchEvent(new Event(DEMO_PLAY_EVENT));
      }}
      className={cn("link-more cursor-pointer rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent", className)}>
      {children}
    </button>
  );
}
