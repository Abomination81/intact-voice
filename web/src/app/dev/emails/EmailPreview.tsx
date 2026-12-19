"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, ExternalLink, FileText, Monitor, Moon, Search, Smartphone, Sun, Zap, CodeXml } from "lucide-react";
import { LogoMark } from "@/components/brand/Logo";
import { cn } from "@/lib/cn";

export type PreviewEntry = {
  key: string;
  id: string;
  name: string;
  variant: string | null;
  category: string;
  trigger: string;
  to: string;
  subject: string;
  preheader: string;
  html: string;
  text: string;
  bytes: number;
};

type Device = "desktop" | "mobile";
type Scheme = "light" | "dark";
type Format = "html" | "text";

const DARK_MQ = "@media (prefers-color-scheme:dark){";

/** Force the email's dark-mode block on or off, so the toggle doesn't depend on the OS setting. */
const withScheme = (html: string, scheme: Scheme) => html.replace(DARK_MQ, scheme === "dark" ? "@media all{" : "@media not all{");

function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { id: T; label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl bg-[#EEF1F6] p-1 ring-1 ring-black/[0.04]">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.id)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium transition-all duration-200",
              on ? "bg-white text-ink shadow-[0_1px_2px_rgba(11,27,63,0.08),0_2px_8px_rgba(11,27,63,0.06)]" : "text-[#5A6478] hover:text-ink",
            )}
          >
            <o.icon className="size-3.5" strokeWidth={1.9} />
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export type PreviewView = { device: Device; scheme: Scheme; format: Format };

/** Keep the current view in the URL so a preview can be linked or reloaded as-is. */
function syncUrl(params: Record<string, string>) {
  const url = new URL(window.location.href);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  window.history.replaceState(null, "", url);
}

export function EmailPreview({ entries, categories, initial, view, from, templateCount }: { entries: PreviewEntry[]; categories: string[]; initial: string; view: PreviewView; from: string; templateCount: number }) {
  const [active, setActive] = useState(initial);
  const [device, setDeviceState] = useState<Device>(view.device);
  const [scheme, setSchemeState] = useState<Scheme>(view.scheme);
  const [format, setFormatState] = useState<Format>(view.format);
  const setDevice = (v: Device) => { setDeviceState(v); syncUrl({ d: v }); };
  const setScheme = (v: Scheme) => { setSchemeState(v); syncUrl({ s: v }); };
  const setFormat = (v: Format) => { setFormatState(v); syncUrl({ f: v }); };
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState(false);
  const [height, setHeight] = useState(900);
  const frame = useRef<HTMLIFrameElement>(null);

  const entry = entries.find((e) => e.key === active) ?? entries[0];
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? entries.filter((e) => `${e.name} ${e.variant ?? ""} ${e.subject} ${e.category}`.toLowerCase().includes(q)) : entries;
  }, [entries, query]);

  const select = useCallback((key: string) => {
    setActive(key);
    syncUrl({ e: key });
  }, []);

  // ↑/↓ (or j/k) move through the list, unless typing in the search box.
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if ((ev.target as HTMLElement)?.tagName === "INPUT") return;
      const dir = ev.key === "ArrowDown" || ev.key === "j" ? 1 : ev.key === "ArrowUp" || ev.key === "k" ? -1 : 0;
      if (!dir) return;
      ev.preventDefault();
      const i = filtered.findIndex((e) => e.key === active);
      const next = filtered[Math.max(0, Math.min(filtered.length - 1, i + dir))];
      if (next) {
        select(next.key);
        document.getElementById(`item-${next.key}`)?.scrollIntoView({ block: "nearest" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [filtered, active, select]);

  const srcDoc = useMemo(() => withScheme(entry.html, scheme), [entry.html, scheme]);
  const measure = useCallback(() => {
    const doc = frame.current?.contentDocument;
    if (doc?.documentElement) setHeight(Math.max(400, doc.documentElement.scrollHeight));
  }, []);
  useEffect(() => {
    const t = setTimeout(measure, 250);
    return () => clearTimeout(t);
  }, [srcDoc, device, measure]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(format === "html" ? entry.html : entry.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      /* clipboard blocked: ignore */
    }
  };

  const width = device === "desktop" ? 680 : 375;
  const dark = scheme === "dark";

  return (
    <div className="flex min-h-dvh flex-col bg-[#F4F6FA] text-ink">
      {/* Top bar */}
      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-black/[0.06] bg-white/85 px-4 backdrop-blur-xl sm:px-6">
        <LogoMark className="size-7" />
        <div className="flex min-w-0 items-baseline gap-2">
          <h1 className="font-display text-[16px] font-extrabold tracking-[-0.02em]">Email previews</h1>
          <span className="hidden text-[13px] text-[#5A6478] sm:inline">{templateCount} templates · {entries.length} previews</span>
        </div>
        <span className="ml-auto rounded-full bg-[#FDF0E8] px-2.5 py-1 text-[11.5px] font-semibold text-[#C2410C] ring-1 ring-[#F6D4C0]">Dev only · not indexed</span>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Sidebar */}
        <aside className="border-b border-black/[0.06] bg-white lg:sticky lg:top-14 lg:h-[calc(100dvh-3.5rem)] lg:w-[312px] lg:shrink-0 lg:overflow-y-auto lg:border-r lg:border-b-0">
          <div className="p-3 lg:p-4">
            <label className="relative block">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#8A93A6]" strokeWidth={1.9} aria-hidden />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search emails"
                aria-label="Search emails"
                className="h-9 w-full rounded-xl border border-black/[0.08] bg-[#F7F8FB] pr-3 pl-9 text-[13.5px] outline-none placeholder:text-[#8A93A6] focus:border-accent/50 focus:bg-white focus:ring-4 focus:ring-accent/10"
              />
            </label>
            {/* Mobile: compact picker */}
            <select
              className="mt-2 h-9 w-full rounded-xl border border-black/[0.08] bg-white px-3 text-[13.5px] lg:hidden"
              value={entry.key}
              onChange={(e) => select(e.target.value)}
              aria-label="Choose an email"
            >
              {categories.map((cat) => (
                <optgroup key={cat} label={cat}>
                  {filtered.filter((e) => e.category === cat).map((e) => (
                    <option key={e.key} value={e.key}>{e.name}{e.variant ? ` (${e.variant})` : ""}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <nav aria-label="Emails" className="hidden px-2 pb-6 lg:block">
            {categories.map((cat) => {
              const items = filtered.filter((e) => e.category === cat);
              if (!items.length) return null;
              return (
                <div key={cat} className="mb-4">
                  <p className="flex items-center justify-between px-3 pt-2 pb-1.5 text-[11.5px] font-semibold tracking-[0.06em] text-[#8A93A6] uppercase">
                    {cat}
                    <span className="font-medium tracking-normal tabular-nums">{items.length}</span>
                  </p>
                  <ul className="flex flex-col gap-0.5">
                    {items.map((e) => {
                      const on = e.key === entry.key;
                      return (
                        <li key={e.key}>
                          <button
                            id={`item-${e.key}`}
                            type="button"
                            onClick={() => select(e.key)}
                            aria-current={on ? "true" : undefined}
                            className={cn(
                              "group relative block w-full min-w-0 overflow-hidden rounded-xl px-3 py-2.5 text-left transition-colors duration-150",
                              on ? "bg-[#EEF2FF]" : "hover:bg-[#F4F6FA]",
                            )}
                          >
                            {on && <span aria-hidden className="absolute top-2.5 bottom-2.5 left-0 w-[3px] rounded-full bg-accent" />}
                            <span className="flex min-w-0 items-center gap-2">
                              <span className={cn("truncate text-[13.5px] font-medium", on ? "text-ink" : "text-[#2E3A55]")}>{e.name}</span>
                              {e.variant && (
                                <span className={cn("shrink-0 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold", e.variant === "API" ? "bg-[#0B1B3F] text-white" : "bg-white text-[#2B5BFF] ring-1 ring-[#DCE3FB]")}>
                                  {e.variant}
                                </span>
                              )}
                            </span>
                            <span className="mt-0.5 block truncate text-[12px] text-[#8A93A6]">{e.subject}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
            {!filtered.length && <p className="px-3 py-6 text-[13px] text-[#8A93A6]">No emails match “{query}”.</p>}
          </nav>
        </aside>

        {/* Main */}
        <main className="min-w-0 flex-1">
          {/* Envelope */}
          <section className="border-b border-black/[0.06] bg-white px-4 py-5 sm:px-8">
            <div className="mx-auto max-w-[980px]">
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#5A6478]">
                <span className="rounded-md bg-[#F4F6FA] px-2 py-0.5 font-medium">{entry.category}</span>
                <span className="font-mono text-[11.5px] text-[#8A93A6]">{entry.id}</span>
                <span className="text-[#C4CAD6]">·</span>
                <span className="tabular-nums">{(entry.bytes / 1024).toFixed(1)} KB HTML</span>
                {entry.bytes > 102_000 && <span className="font-semibold text-[#C2410C]">Gmail clips over 102 KB</span>}
              </div>
              <div className="mt-3 flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#EEF2FF] ring-1 ring-[#DCE3FB]">
                  <LogoMark className="size-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
                    <span className="font-semibold text-ink">{from.replace(/ <.*/, "")}</span>
                    <span className="truncate text-[#8A93A6]">{from.match(/<(.*)>/)?.[1]}</span>
                    <span className="text-[#8A93A6]">to {entry.to}</span>
                  </div>
                  <h2 className="mt-1 font-display text-[19px] leading-snug font-extrabold tracking-[-0.02em] text-balance sm:text-[21px]">{entry.subject}</h2>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-[#5A6478]">
                    <span className="mr-1.5 rounded bg-[#F4F6FA] px-1.5 py-px text-[10.5px] font-semibold tracking-[0.04em] text-[#8A93A6] uppercase">Preheader</span>
                    {entry.preheader}
                  </p>
                </div>
              </div>
              <p className="mt-4 flex gap-2 rounded-xl bg-[#F7F8FB] px-3 py-2.5 text-[12.5px] leading-relaxed text-[#5A6478] ring-1 ring-black/[0.04]">
                <Zap className="mt-0.5 size-3.5 shrink-0 text-accent" strokeWidth={2} aria-hidden />
                <span><span className="font-semibold text-ink">Sent when: </span>{entry.trigger}</span>
              </p>
            </div>
          </section>

          {/* Toolbar */}
          <div className="sticky top-14 z-10 border-b border-black/[0.06] bg-[#F4F6FA]/90 px-4 py-2.5 backdrop-blur-xl sm:px-8">
            <div className="mx-auto flex max-w-[980px] flex-wrap items-center gap-2">
              <Segmented label="Width" value={device} onChange={setDevice} options={[{ id: "desktop", label: "Desktop 600", icon: Monitor }, { id: "mobile", label: "Mobile 375", icon: Smartphone }]} />
              <Segmented label="Color scheme" value={scheme} onChange={setScheme} options={[{ id: "light", label: "Light", icon: Sun }, { id: "dark", label: "Dark", icon: Moon }]} />
              <Segmented label="Format" value={format} onChange={setFormat} options={[{ id: "html", label: "HTML", icon: CodeXml }, { id: "text", label: "Plain text", icon: FileText }]} />
              <div className="ml-auto flex items-center gap-2">
                <button type="button" onClick={copy} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white px-3 text-[13px] font-medium text-ink ring-1 ring-black/[0.08] transition hover:ring-black/[0.16]">
                  {copied ? <Check className="size-3.5 text-[#0A7A50]" strokeWidth={2.2} /> : <Copy className="size-3.5" strokeWidth={1.9} />}
                  {copied ? "Copied" : `Copy ${format === "html" ? "HTML" : "text"}`}
                </button>
                <a href={`/dev/emails/raw/${entry.key}${format === "text" ? "?format=text" : ""}`} target="_blank" rel="noopener" className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white px-3 text-[13px] font-medium text-ink ring-1 ring-black/[0.08] transition hover:ring-black/[0.16]">
                  <ExternalLink className="size-3.5" strokeWidth={1.9} /> Open raw
                </a>
              </div>
            </div>
          </div>

          {/* Stage */}
          <div className={cn("px-3 py-8 transition-colors duration-300 sm:px-8 sm:py-10", dark ? "bg-[#05070D]" : "bg-bg-subtle")}>
            <div
              className={cn(
                "mx-auto max-w-full overflow-hidden transition-[width] duration-300 ease-[cubic-bezier(.2,.8,.2,1)]",
                device === "mobile" ? "rounded-[38px] p-2.5 ring-1 shadow-[0_30px_80px_-20px_rgba(11,27,63,0.35)]" : "rounded-2xl ring-1 shadow-[0_24px_70px_-24px_rgba(11,27,63,0.28)]",
                dark ? "bg-[#1A1F2B] ring-white/10" : "bg-white ring-black/[0.06]",
              )}
              style={{ width: device === "mobile" ? width + 20 : width }}
            >
              {device === "desktop" && (
                <div className={cn("flex h-9 items-center gap-1.5 border-b px-3.5", dark ? "border-white/10" : "border-black/[0.06]")}>
                  <span className="size-2.5 rounded-full bg-[#FF5F57]" />
                  <span className="size-2.5 rounded-full bg-[#FEBC2E]" />
                  <span className="size-2.5 rounded-full bg-[#28C840]" />
                  <span className={cn("ml-3 truncate text-[11.5px]", dark ? "text-white/50" : "text-[#8A93A6]")}>{entry.subject}</span>
                </div>
              )}
              <div className={cn(device === "mobile" && "overflow-hidden rounded-[30px]")}>
                {format === "html" ? (
                  <iframe
                    ref={frame}
                    key={`${entry.key}-${device}`}
                    title={`Preview: ${entry.subject}`}
                    srcDoc={srcDoc}
                    onLoad={measure}
                    className="block w-full border-0"
                    style={{ height, colorScheme: scheme }}
                    sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                  />
                ) : (
                  <pre className={cn("overflow-x-auto px-6 py-6 font-mono text-[12.5px] leading-[1.7] whitespace-pre-wrap", dark ? "bg-[#0B0F18] text-[#C9D1E3]" : "bg-white text-[#2E3A55]")}>{entry.text}</pre>
                )}
              </div>
            </div>
            <p className={cn("mx-auto mt-5 max-w-[680px] text-center text-[12px] leading-relaxed", dark ? "text-white/45" : "text-[#8A93A6]")}>
              {format === "html"
                ? dark
                  ? "Dark: the email's own prefers-color-scheme styles, as Apple Mail, iOS Mail and Outlook for Mac apply them. Gmail and Outlook for Windows invert colors their own way."
                  : "Images load from /brand/email here; sent emails use absolute https URLs on the production domain."
                : "The plain-text part sent alongside the HTML, for clients and people who prefer it."}
              {" "}Use ↑ ↓ to switch emails.
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
