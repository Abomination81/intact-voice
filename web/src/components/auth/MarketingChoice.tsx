"use client";
/**
 * The follow-up email choice at signup (and on the consent step). EU/EEA/UK/CH visitors, or anyone whose country is
 * unknown, get an unticked box; everyone else gets a notice, because those emails are on by default there. Every
 * email carries a one-click unsubscribe either way. See lib/regions.ts and engine/src/lifecycle.ts.
 */
export function MarketingChoice({ id, required, checked, onChange }: { id: string; required: boolean; checked: boolean; onChange: (v: boolean) => void }) {
  if (!required) return <p className="text-[12.5px] leading-relaxed text-muted">We&apos;ll send a few emails about your free try. Unsubscribe anytime.</p>;
  return (
    <label htmlFor={`${id}-marketing`} className="flex cursor-pointer items-start gap-3 px-3.5 text-[13px] leading-relaxed text-ink-2">
      <input id={`${id}-marketing`} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]" />
      <span>Send me tips and product emails. Unsubscribe anytime.</span>
    </label>
  );
}
