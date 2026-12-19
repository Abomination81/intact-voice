"use client";
import { Command } from "cmdk";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { BookOpen, CornerDownLeft, FlaskConical, KeyRound, Plus, Radio, Search, Wallet } from "lucide-react";
import { useDash } from "./context";
import { flatNav } from "./nav";
import { EASE, Kbd, useIsClient } from "./ui";

const itemCls =
  "flex h-10 cursor-pointer select-none items-center gap-3 rounded-xl px-3 text-[14px] text-ink-2 data-[selected=true]:bg-bg-subtle data-[selected=true]:text-ink [&_svg]:size-4 [&_svg]:text-muted";
const groupCls =
  "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.08em] [&_[cmdk-group-heading]]:text-muted";

export function CommandMenu() {
  const { commandOpen: open, setCommandOpen: setOpen, env, setEnv, toast } = useDash();
  const router = useRouter();
  const isClient = useIsClient();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen(!open); }
      if (e.key === "Escape" && open) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  const go = (href: string) => { setOpen(false); router.push(href); };

  if (!isClient) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[85] flex items-start justify-center px-3 pt-[12vh]">
          <motion.div className="absolute inset-0 bg-[rgba(15,17,22,.28)] backdrop-blur-[6px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
          <motion.div initial={{ opacity: 0, scale: 0.97, y: -8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98, y: -6 }} transition={{ duration: 0.22, ease: EASE }}
            className="relative w-full max-w-[580px] overflow-hidden rounded-[22px] bg-white shadow-[var(--shadow-float)] ring-1 ring-black/[.06]">
            <Command label="Command menu" loop>
              <div className="flex items-center gap-2.5 border-b border-line px-4">
                <Search className="size-[18px] text-muted" strokeWidth={1.75} />
                <Command.Input autoFocus placeholder="Jump to a page or run an action…" className="h-14 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-muted/80" />
                <Kbd>esc</Kbd>
              </div>
              <Command.List className="max-h-[min(380px,60vh)] overflow-y-auto p-2">
                <Command.Empty className="px-3 py-10 text-center text-[13.5px] text-muted">No results.</Command.Empty>
                <Command.Group heading="Pages" className={groupCls}>
                  {flatNav.map((n) => {
                    const Icon = n.icon;
                    return (
                      <Command.Item key={n.href} value={`page ${n.label}`} onSelect={() => go(n.href)} className={itemCls}>
                        <Icon strokeWidth={1.75} /> <span className="flex-1">{n.label}</span>
                        <CornerDownLeft className="opacity-0 [[data-selected=true]_&]:opacity-100" />
                      </Command.Item>
                    );
                  })}
                </Command.Group>
                <Command.Group heading="Actions" className={groupCls}>
                  <Command.Item value="create api key new" onSelect={() => go("/dashboard/keys?new=1")} className={itemCls}><KeyRound strokeWidth={1.75} /> Create API key</Command.Item>
                  <Command.Item value="new voice profile" onSelect={() => go("/dashboard/voices?new=1")} className={itemCls}><Plus strokeWidth={1.75} /> New voice profile</Command.Item>
                  <Command.Item value="plan billing words pay as you go" onSelect={() => go("/dashboard/billing")} className={itemCls}><Wallet strokeWidth={1.75} /> Plan and billing</Command.Item>
                  <Command.Item value="toggle test mode environment live" onSelect={() => { const next = env === "live" ? "test" : "live"; setEnv(next); setOpen(false); toast(next === "test" ? "Test mode on" : "Live mode", { tone: next === "test" ? "warn" : "success" }); }} className={itemCls}>
                    {env === "live" ? <FlaskConical strokeWidth={1.75} /> : <Radio strokeWidth={1.75} />} Switch to {env === "live" ? "Test" : "Live"} mode
                  </Command.Item>
                  <Command.Item value="docs documentation api reference" onSelect={() => go("/docs")} className={itemCls}><BookOpen strokeWidth={1.75} /> Open documentation</Command.Item>
                </Command.Group>
              </Command.List>
              <div className="flex items-center gap-4 border-t border-line bg-bg-subtle/60 px-4 py-2.5 text-[12px] text-muted">
                <span className="inline-flex items-center gap-1.5"><Kbd>↑</Kbd><Kbd>↓</Kbd> navigate</span>
                <span className="inline-flex items-center gap-1.5"><Kbd>↵</Kbd> open</span>
              </div>
            </Command>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
