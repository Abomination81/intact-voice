import Link from "next/link";
import { Fragment } from "react";
import { resolve } from "./tokens";

const PATTERN = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|`([^`]+)`|\*([^*\s][^*]*)\*/.source;

/** Renders the guide inline syntax: [text](url), **bold**, `code`, *em*. Server component. */
export function Inline({ text }: { text: string }) {
  const s = resolve(text);
  const out: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  const RE = new RegExp(PATTERN, "g");
  while ((m = RE.exec(s))) {
    if (m.index > last) out.push(<Fragment key={k++}>{s.slice(last, m.index)}</Fragment>);
    if (m[1] !== undefined) {
      const href = m[2];
      out.push(
        href.startsWith("/") || href.startsWith("#")
          ? <Link key={k++} href={href}>{m[1]}</Link>
          : <a key={k++} href={href} target="_blank" rel="noopener noreferrer">{m[1]}</a>,
      );
    } else if (m[3] !== undefined) out.push(<strong key={k++}>{m[3]}</strong>);
    else if (m[4] !== undefined) out.push(<code key={k++}>{m[4]}</code>);
    else if (m[5] !== undefined) out.push(<em key={k++}>{m[5]}</em>);
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push(<Fragment key={k++}>{s.slice(last)}</Fragment>);
  return <>{out}</>;
}
