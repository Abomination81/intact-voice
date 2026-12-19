"use client";
import { useId, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Plus } from "lucide-react";
import type { Field } from "@/lib/api";
import { ParamRow } from "./ParamRow";
import { cn } from "@/lib/cn";

/** "Show child attributes" expander for object / array fields. */
export function ChildAttributes({ fields }: { fields: Field[] }) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  const id = useId();
  return (
    <div className="-mt-1 mb-5 overflow-hidden rounded-xl border border-night-line">
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={id}
        className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-[13px] text-night-muted transition-colors hover:bg-white/[.03] hover:text-night-ink">
        <Plus className={cn("size-3.5 transition-transform duration-300", open && "rotate-45")} />
        {open ? "Hide" : "Show"} child attributes
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div id={id} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}>
            <div className="divide-y divide-night-line border-t border-night-line px-4">
              {fields.map((f) => <ParamRow key={f.name} f={f} compact />)}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
