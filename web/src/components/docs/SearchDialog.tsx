"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowDown, ArrowUp, CornerDownLeft, FileText, Hash, Search } from "lucide-react";
import { docPages, type Method } from "@/lib/docs/nav";
import { MethodPill, Kbd } from "./Blocks";
import { cn } from "@/lib/cn";

export type SearchEntry = {
  href: string; title: string; group: string; kind: "page" | "endpoint" | "section";
  method?: Method; path?: string; parent?: string; text?: string;
};

export const OPEN_SEARCH_EVENT = "docs:open-search";
export const openSearch = () => window.dispatchEvent(new Event(OPEN_SEARCH_EVENT));

const suggested = ["/docs/quickstart", "/docs/api/rewrite", "/docs/api/detect", "/docs/concepts/fidelity", "/docs/errors"];

/** ⌘K / Ctrl+K command palette over every doc page, endpoint and section heading. */
export function SearchDialog({ index }: { index: SearchEntry[] }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const router = useRouter();
  const reduce = useReducedMotion();
  const returnFocus = useRef<HTMLElement | null>(null);

  const show = useCallback(() => {
    returnFocus.current = document.activeElement as HTMLElement | null;
    setQ("");
    setOpen(true);
  }, []);
  const close = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => returnFocus.current?.focus?.());
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) close(); else show();
      } else if (e.key === "/" && !open) {
        const t = e.target as HTMLElement;
        if (t.closest("input, textarea, [contenteditable=true]")) return;
        e.preventDefault(); show();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_SEARCH_EVENT, show);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener(OPEN_SEARCH_EVENT, show); };
  }, [open, show, close]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  const go = (href: string) => { setOpen(false); router.push(href); };

  const pages = index.filter((e) => e.kind === "page");
  const eps = index.filter((e) => e.kind === "endpoint");
  const sections = index.filter((e) => e.kind === "section");
  const searching = q.trim().length > 0;
  const pageGroups = [...new Set(pages.map((p) => p.group))];
  const shownPages = searching ? pages : suggested.map((h) => index.find((e) => e.href === h)).filter((e): e is SearchEntry => !!e);

  const itemCls = "group flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] text-night-ink/85 outline-none transition-colors data-[selected=true]:bg-white/[.07] data-[selected=true]:text-white";
  const headingCls = "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:text-[11.5px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-night-muted";

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70] flex items-start justify-center px-3 pt-[10vh] sm:pt-[14vh]"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : 0.18 }}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-[6px]" onClick={close} aria-hidden />
          <motion.div role="dialog" aria-modal="true" aria-label="Search documentation"
            initial={reduce ? false : { opacity: 0, y: -12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 420, damping: 34 }}
            onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); close(); } if (e.key === "Tab") e.preventDefault(); }}
            className="relative w-full max-w-[640px] overflow-hidden rounded-2xl border border-white/10 bg-night-2/95 shadow-[0_40px_120px_-20px_rgba(0,0,0,.8)] backdrop-blur-xl">
            <Command label="Search documentation" loop className="flex max-h-[min(72vh,560px)] flex-col">
              <div className="flex items-center gap-3 border-b border-night-line px-4">
                <Search className="size-[18px] shrink-0 text-night-muted" strokeWidth={1.75} aria-hidden />
                <Command.Input autoFocus value={q} onValueChange={setQ} placeholder="Search guides, endpoints, errors…"
                  className="h-14 min-w-0 flex-1 bg-transparent text-[15.5px] text-night-ink outline-none placeholder:text-night-muted/70" />
                <button onClick={close} className="shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-accent" aria-label="Close search"><Kbd>Esc</Kbd></button>
              </div>
              <Command.List className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 [scrollbar-width:thin]", headingCls)}>
                <Command.Empty className="px-4 py-12 text-center text-[14px] text-night-muted">
                  No results for <span className="text-night-ink">“{q}”</span>. Try “fidelity”, “429” or “webhook”.
                </Command.Empty>

                {searching ? pageGroups.map((grp) => (
                  <Command.Group key={grp} heading={grp}>
                    {pages.filter((p) => p.group === grp).map((p) => <PageItem key={p.href} e={p} cls={itemCls} onSelect={go} />)}
                  </Command.Group>
                )) : (
                  <Command.Group heading="Suggested">
                    {shownPages.map((p) => p.kind === "endpoint"
                      ? <EndpointItem key={p.href} e={p} cls={itemCls} onSelect={go} />
                      : <PageItem key={p.href} e={p} cls={itemCls} onSelect={go} />)}
                  </Command.Group>
                )}

                <Command.Group heading="API Reference">
                  {(searching ? eps : eps.filter((e) => !suggested.includes(e.href))).map((e) => <EndpointItem key={e.href} e={e} cls={itemCls} onSelect={go} />)}
                </Command.Group>

                {searching && (
                  <Command.Group heading="Sections">
                    {sections.map((s) => (
                      <Command.Item key={s.href} value={`${s.title} ${s.parent} ${s.href}`} keywords={s.text ? [s.text] : undefined} onSelect={() => go(s.href)} className={itemCls}>
                        <Hash className="size-4 shrink-0 text-night-muted" strokeWidth={1.75} aria-hidden />
                        <span className="min-w-0 flex-1 truncate">{s.title}</span>
                        <span className="hidden shrink-0 text-[12px] text-night-muted sm:inline">{s.parent}</span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}
              </Command.List>
              <div className="hidden items-center gap-4 border-t border-night-line px-4 py-2.5 text-[12px] text-night-muted sm:flex">
                <span className="inline-flex items-center gap-1.5"><Kbd><ArrowUp className="size-3" /></Kbd><Kbd><ArrowDown className="size-3" /></Kbd> navigate</span>
                <span className="inline-flex items-center gap-1.5"><Kbd><CornerDownLeft className="size-3" /></Kbd> open</span>
                <span className="inline-flex items-center gap-1.5"><Kbd>esc</Kbd> close</span>
              </div>
            </Command>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function PageItem({ e, cls, onSelect }: { e: SearchEntry; cls: string; onSelect: (h: string) => void }) {
  const meta = docPages.find((p) => p.href === e.href);
  const iconCls = "size-3.5 text-night-muted group-data-[selected=true]:text-[#8fbcff]";
  return (
    <Command.Item value={`${e.title} ${e.group} ${e.href}`} keywords={e.text ? [e.text] : undefined} onSelect={() => onSelect(e.href)} className={cls}>
      <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-white/[.05] ring-1 ring-inset ring-white/10">{meta ? <meta.icon className={iconCls} strokeWidth={1.75} aria-hidden /> : <FileText className={iconCls} strokeWidth={1.75} aria-hidden />}</span>
      <span className="min-w-0 flex-1 truncate">{e.title}</span>
      <span className="hidden shrink-0 text-[12px] text-night-muted sm:inline">{e.group}</span>
    </Command.Item>
  );
}

function EndpointItem({ e, cls, onSelect }: { e: SearchEntry; cls: string; onSelect: (h: string) => void }) {
  return (
    <Command.Item value={`${e.title} ${e.method} ${e.path} ${e.href}`} keywords={[e.group, e.text ?? ""]} onSelect={() => onSelect(e.href)} className={cls}>
      {e.method && <MethodPill method={e.method} size="xs" className="w-[42px]" />}
      <span className="min-w-0 flex-1 truncate">{e.title}</span>
      <code className="hidden shrink-0 font-mono text-[12px] text-night-muted sm:inline">{e.path}</code>
    </Command.Item>
  );
}
