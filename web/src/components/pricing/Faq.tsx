/** Billing questions as a plain list: short answers, all visible. Server component. */
export function Faq({ items }: { items: { q: string; a: string }[] }) {
  return (
    <dl className="border-t border-line">
      {items.map((it) => (
        <div key={it.q} className="border-b border-line py-6">
          <dt className="text-[18px] font-semibold tracking-[-0.01em] text-ink">{it.q}</dt>
          <dd className="mt-2 text-[16px] leading-relaxed text-muted">{it.a}</dd>
        </div>
      ))}
    </dl>
  );
}
