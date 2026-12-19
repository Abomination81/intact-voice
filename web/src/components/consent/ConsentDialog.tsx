"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Lock, X } from "lucide-react";
import { cn } from "@/lib/cn";
import type { ConsentChoice } from "@/lib/consent";

/** Preferences dialog (native <dialog>: focus is trapped and Esc closes it). */
export function ConsentDialog({ open, gpc, initial, hasChoice, onClose, onSave }: {
  open: boolean; gpc: boolean; initial: ConsentChoice; hasChoice: boolean;
  onClose: () => void; onSave: (c: ConsentChoice) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [choice, setChoice] = useState<ConsentChoice>(initial);
  const [prevOpen, setPrevOpen] = useState(open);

  // Reset the toggles to the stored choice each time the dialog opens.
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setChoice(initial);
  }

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog ref={ref} aria-labelledby={titleId} onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="m-auto max-h-[calc(100dvh-24px)] w-[calc(100%-24px)] max-w-[560px] overflow-hidden rounded-[26px] bg-white p-0 text-ink shadow-[var(--shadow-float)] ring-1 ring-black/[.06] backdrop:bg-[rgba(11,27,63,.38)] backdrop:backdrop-blur-[3px]">
      <div className="max-h-[calc(100dvh-24px)] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 px-6 pt-6 sm:px-7 sm:pt-7">
          <div>
            <h2 id={titleId} className="font-display text-[22px] font-semibold tracking-[-0.02em]">Cookie settings</h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-muted">
              Choose what may run on our marketing pages. Change it any time from &ldquo;Cookie settings&rdquo; in the footer.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="-mt-1 -mr-2 grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-bg-subtle hover:text-ink">
            <X className="size-[18px]" strokeWidth={1.75} />
          </button>
        </div>

        <div className="mt-5 space-y-2.5 px-6 sm:px-7">
          <Row title="Necessary" locked
            body="Sign-in, security and remembering this choice. These keep the site working and can't be turned off." />
          <Row title="Analytics" checked={choice.analytics} onChange={(v) => setChoice((c) => ({ ...c, analytics: v }))}
            body="An analytics tool counts visits and which pages help people decide. No text you write is ever sent." />
          <Row title="Advertising" checked={choice.advertising} onChange={(v) => setChoice((c) => ({ ...c, advertising: v }))}
            body={<>Lets search, social and video advertising platforms measure which ads bring people here. Marketing pages only, never inside the app.</>}
            note={gpc ? "Off by default because your browser sends Global Privacy Control. \u201cAccept all\u201d leaves it off; switch it on here if you want it." : undefined} />
        </div>

        <p className="mt-4 px-6 text-[12.5px] leading-relaxed text-muted sm:px-7">
          Details in the <Link href="/legal/cookies" onClick={onClose} className="text-ink-2 underline underline-offset-2">Cookie policy</Link> and{" "}
          <Link href="/legal/privacy#your-choices" onClick={onClose} className="text-ink-2 underline underline-offset-2">Your privacy choices</Link>.
          {hasChoice ? " Your current choice is shown above." : ""}
        </p>

        <div className="mt-6 flex flex-col-reverse gap-2 border-t border-line bg-bg-subtle/70 px-6 py-4 sm:flex-row sm:justify-end sm:px-7">
          <Btn onClick={() => onSave({ analytics: false, advertising: false })}>Reject all</Btn>
          <Btn onClick={() => onSave({ analytics: true, advertising: !gpc || choice.advertising })}>Accept all</Btn>
          <Btn primary onClick={() => onSave(choice)}>Save choices</Btn>
        </div>
      </div>
    </dialog>
  );
}

function Btn({ children, primary, onClick }: { children: React.ReactNode; primary?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className={cn("inline-flex h-10 items-center justify-center rounded-full px-5 text-[14px] font-medium transition-colors",
        primary ? "bg-ink text-white hover:bg-ink-2" : "bg-white text-ink ring-1 ring-black/[.12] hover:bg-white/70")}>
      {children}
    </button>
  );
}

function Row({ title, body, note, locked, checked, onChange }: {
  title: string; body: React.ReactNode; note?: string; locked?: boolean; checked?: boolean; onChange?: (v: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-start gap-4 rounded-2xl bg-bg-subtle/70 p-4 ring-1 ring-black/[.04]">
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className="text-[14.5px] font-semibold text-ink">{title}</label>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">{body}</p>
        {note && <p className="mt-1.5 text-[12.5px] text-ink-2">{note}</p>}
      </div>
      {locked ? (
        <span id={id} className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[12px] font-medium text-ink-2 ring-1 ring-black/[.06]">
          <Lock className="size-3" strokeWidth={2} /> Always on
        </span>
      ) : (
        <button id={id} type="button" role="switch" aria-checked={!!checked} onClick={() => onChange?.(!checked)}
          className={cn("relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
            checked ? "bg-accent" : "bg-black/[.14]")}>
          <span className={cn("absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,.25)] transition-transform duration-300 ease-[var(--ease-apple)]",
            checked && "translate-x-5")} />
          <span className="sr-only">{checked ? "On" : "Off"}</span>
        </button>
      )}
    </div>
  );
}
