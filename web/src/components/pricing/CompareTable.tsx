"use client";
import { Check, Minus } from "lucide-react";
import { compare, type Cell } from "./content";
import { usePricing } from "./PricingContext";

/** Six-row comparison for the selected product. Scrolls sideways inside its card on phones. */
export function CompareTable() {
  const { product } = usePricing();
  const { cols, rows, note } = compare[product];
  return (
    <>
      <div className="overflow-x-auto rounded-[24px] bg-white px-5 py-2 sm:px-7">
        <table className="w-full min-w-[600px] border-collapse text-[15px]">
          <caption className="sr-only">{product === "app" ? "Web app" : "API"} plans compared</caption>
          <thead>
            <tr>
              <th scope="col" className="py-4"><span className="sr-only">Feature</span></th>
              {cols.map((c) => (
                <th key={c} scope="col" className="px-2 py-4 text-center font-display text-[17px] font-bold text-ink">{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-t border-line">
                <th scope="row" className="py-4 pr-4 text-left font-medium text-ink-2">{r.label}</th>
                {r.values.map((v, i) => (
                  <td key={i} className="px-2 py-4 text-center text-ink tabular-nums"><CellValue v={v} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {note && <p className="mt-4 text-center text-[13px] text-caption">{note}</p>}
    </>
  );
}

function CellValue({ v }: { v: Cell }) {
  if (v === true) return <><Check aria-hidden className="mx-auto size-4 text-ink" strokeWidth={2.5} /><span className="sr-only">Included</span></>;
  if (v === false) return <><Minus aria-hidden className="mx-auto size-4 text-line-strong" /><span className="sr-only">Not included</span></>;
  return <>{v}</>;
}
