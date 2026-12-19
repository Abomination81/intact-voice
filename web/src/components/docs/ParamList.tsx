import type { Field } from "@/lib/api";
import { ParamRow } from "./ParamRow";
import { ChildAttributes } from "./ChildAttributes";

/** Mintlify-style parameter section. `nested` maps a field name to its child attributes (shown in an expander). */
export function ParamList({ title, id, fields, aside, nested }: {
  title: string; id: string; fields: Field[]; aside?: React.ReactNode; nested?: Record<string, Field[]>;
}) {
  if (!fields.length) return null;
  return (
    <section className="mt-12 first:mt-0">
      <div className="flex items-baseline justify-between gap-3 border-b border-night-line pb-3">
        <h2 id={id} className="text-[18px] font-semibold tracking-[-0.01em] text-night-ink">{title}</h2>
        {aside && <span className="text-[12.5px] text-night-muted">{aside}</span>}
      </div>
      {fields.map((f) => (
        <div key={f.name} className="border-b border-night-line last:border-0">
          <ParamRow f={f} />
          {nested?.[f.name] && <ChildAttributes fields={nested[f.name]} />}
        </div>
      ))}
    </section>
  );
}
