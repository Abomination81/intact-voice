/**
 * Email building blocks. Table-based so they hold up in Outlook for Windows (Word rendering engine),
 * Gmail (strips <style> in some contexts, so every look is also inlined) and Apple Mail.
 * Class names prefixed `e-` hook into the dark-mode and mobile rules in theme.ts.
 */
import { Button as REButton } from "@react-email/components";
import type { CSSProperties, ReactNode } from "react";
import { c, font } from "./theme";

/** Legacy HTML attributes React's types don't know about (bgcolor, valign). Outlook relies on them. */
const attrs = (a: Record<string, string | number>) => a as Record<string, string>;

export const tableProps = { role: "presentation", cellPadding: 0, cellSpacing: 0, border: 0, width: "100%" } as const;

export function Table({ children, style, className, width = "100%", align }: { children: ReactNode; style?: CSSProperties; className?: string; width?: string | number; align?: "center" | "left" | "right" }) {
  return (
    <table {...tableProps} width={width} align={align} className={className} style={{ borderCollapse: "separate", ...style }}>
      <tbody>{children}</tbody>
    </table>
  );
}

/** Marker elements swapped for Outlook ghost-table conditional comments in renderEmail. */
export const MsoOpen = ({ width = 600 }: { width?: number }) => <i data-mso="open" data-w={width} />;
export const MsoClose = () => <i data-mso="close" />;

/* ---------------- Type ---------------- */

export function Eyebrow({ children, tone = "blue" }: { children: ReactNode; tone?: "blue" | "orange" | "green" }) {
  const color = tone === "orange" ? c.orange : tone === "green" ? c.green : c.blue;
  return (
    <p className={tone === "orange" ? "e-orange" : tone === "green" ? "e-green" : "e-link"} style={{ margin: "0 0 14px", fontFamily: font.body, fontSize: 13, lineHeight: "18px", fontWeight: 600, letterSpacing: "0.2px", color }}>
      {children}
    </p>
  );
}

export function H1({ children }: { children: ReactNode }) {
  return (
    <h1 className="e-h1 e-ink" style={{ margin: "0 0 14px", fontFamily: font.display, fontSize: 26, lineHeight: "33px", fontWeight: 800, letterSpacing: "-0.5px", color: c.ink, msoLineHeightRule: "exactly" } as CSSProperties}>
      {children}
    </h1>
  );
}

export function H2({ children, mt = 32 }: { children: ReactNode; mt?: number }) {
  return (
    <h2 className="e-ink" style={{ margin: `${mt}px 0 10px`, fontFamily: font.display, fontSize: 17, lineHeight: "24px", fontWeight: 800, letterSpacing: "-0.2px", color: c.ink }}>
      {children}
    </h2>
  );
}

export function P({ children, size = 15, muted = false, mt = 0, mb = 16, align }: { children: ReactNode; size?: number; muted?: boolean; mt?: number; mb?: number; align?: "center" | "left" }) {
  return (
    <p className={muted ? "e-muted" : "e-body"} style={{ margin: `${mt}px 0 ${mb}px`, fontFamily: font.body, fontSize: size, lineHeight: `${Math.round(size * 1.6)}px`, color: muted ? c.muted : c.body, textAlign: align }}>
      {children}
    </p>
  );
}

/** Bold. Short strings (dates, amounts) never break across lines. */
export const B = ({ children }: { children: ReactNode }) => (
  <strong className="e-ink" style={{ fontWeight: 600, color: c.ink, whiteSpace: typeof children === "string" && children.length <= 16 ? "nowrap" : undefined }}>{children}</strong>
);

export function A({ href, children, plain = false }: { href: string; children: ReactNode; plain?: boolean }) {
  return (
    <a href={href} target="_blank" rel="noopener" className="e-link" style={{ color: c.blue, fontWeight: plain ? 400 : 600, textDecoration: plain ? "underline" : "none" }}>
      {children}
    </a>
  );
}

export const Mono = ({ children, nowrap = false }: { children: ReactNode; nowrap?: boolean }) => (
  <span className="e-ink" style={{ fontFamily: font.mono, fontSize: "0.92em", color: c.ink, whiteSpace: nowrap ? "nowrap" : undefined }}>{children}</span>
);

/* ---------------- Buttons ---------------- */

/** Bulletproof button: the cell carries the colour (Outlook), the link carries the padding (everyone else). */
export function Button({ href, children, variant = "primary", full = false }: { href: string; children: ReactNode; variant?: "primary" | "secondary"; full?: boolean }) {
  const primary = variant === "primary";
  return (
    <table {...tableProps} width={full ? "100%" : undefined} className={full ? "e-full e-btn-t" : "e-btn-t"} style={{ borderCollapse: "separate" }}>
      <tbody>
        <tr>
          <td
            {...attrs({ bgcolor: primary ? c.blue : c.card })}
            align="center"
            className={primary ? undefined : "e-btn2"}
            style={{ borderRadius: 10, backgroundColor: primary ? c.blue : c.card, border: primary ? `1px solid ${c.blue}` : `1px solid #CDD5E6` }}
          >
            <REButton
              href={href}
              target="_blank"
              style={{
                display: full ? "block" : "inline-block",
                padding: "13px 22px",
                fontFamily: font.body,
                fontSize: 15,
                lineHeight: "20px",
                fontWeight: 600,
                color: primary ? "#FFFFFF" : c.ink,
                textDecoration: "none",
                borderRadius: 10,
                textAlign: "center",
              }}
            >
              {children}
            </REButton>
          </td>
        </tr>
      </tbody>
    </table>
  );
}

/** One or two buttons. Side by side on desktop, stacked full-width on phones. */
export function Actions({ primary, secondary, mt = 24, mb = 8 }: { primary: { href: string; label: string }; secondary?: { href: string; label: string }; mt?: number; mb?: number }) {
  return (
    <table {...tableProps} width="auto" style={{ margin: `${mt}px 0 ${mb}px`, borderCollapse: "separate" }} className="e-full">
      <tbody>
        <tr>
          <td className="e-stack e-stack-gap" style={{ paddingRight: secondary ? 10 : 0 }}>
            <Button href={primary.href}>{primary.label}</Button>
          </td>
          {secondary && (
            <td className="e-stack">
              <Button href={secondary.href} variant="secondary">{secondary.label}</Button>
            </td>
          )}
        </tr>
      </tbody>
    </table>
  );
}

/* ---------------- Blocks ---------------- */

type Tone = "mist" | "orange" | "green" | "plain";
const toneStyle: Record<Tone, { bg: string; border: string; cls: string }> = {
  mist: { bg: c.mist, border: c.mistLine, cls: "e-mist" },
  orange: { bg: c.orangeBg, border: c.orangeLine, cls: "e-orange-bg" },
  green: { bg: c.greenBg, border: "#CBE9DA", cls: "e-green-bg" },
  plain: { bg: c.card, border: c.line, cls: "e-card" },
};

export function Panel({ children, tone = "mist", mt = 20, mb = 20, pad = "18px 20px" }: { children: ReactNode; tone?: Tone; mt?: number; mb?: number; pad?: string }) {
  const t = toneStyle[tone];
  return (
    <table {...tableProps} style={{ margin: `${mt}px 0 ${mb}px`, borderCollapse: "separate" }}>
      <tbody>
        <tr>
          <td {...attrs({ bgcolor: t.bg })} className={t.cls} style={{ padding: pad, backgroundColor: t.bg, border: `1px solid ${t.border}`, borderRadius: 12 }}>
            {children}
          </td>
        </tr>
      </tbody>
    </table>
  );
}

/** Callout with a bold lead-in, e.g. "Wasn't you?" */
export function Callout({ title, children, tone = "mist" }: { title: string; children: ReactNode; tone?: Tone }) {
  const titleColor = tone === "orange" ? c.orange : tone === "green" ? c.green : c.ink;
  return (
    <Panel tone={tone}>
      <p className={tone === "orange" ? "e-orange" : tone === "green" ? "e-green" : "e-ink"} style={{ margin: "0 0 4px", fontFamily: font.body, fontSize: 15, lineHeight: "22px", fontWeight: 600, color: titleColor }}>
        {title}
      </p>
      <p className="e-body" style={{ margin: 0, fontFamily: font.body, fontSize: 14.5, lineHeight: "23px", color: c.body }}>
        {children}
      </p>
    </Panel>
  );
}

/** Label / value list with hairlines, like a receipt. */
export function Rows({ rows, mt = 16, mb = 20, strongLast = false, labelWidth = "42%" }: { rows: [ReactNode, ReactNode][]; mt?: number; mb?: number; strongLast?: boolean; labelWidth?: string }) {
  return (
    <table {...tableProps} style={{ margin: `${mt}px 0 ${mb}px`, borderCollapse: "collapse" }}>
      <tbody>
        {rows.map(([k, v], i) => {
          const last = i === rows.length - 1;
          const strong = strongLast && last;
          return (
            <tr key={i}>
              <td className="e-muted e-line" valign="top" style={{ padding: "11px 12px 11px 0", borderTop: `1px solid ${c.line}`, borderBottom: last ? `1px solid ${c.line}` : undefined, fontFamily: font.body, fontSize: 14, lineHeight: "21px", color: c.muted, width: labelWidth }}>
                {k}
              </td>
              <td className="e-ink e-line" valign="top" align="right" style={{ padding: "11px 0", borderTop: `1px solid ${c.line}`, borderBottom: last ? `1px solid ${c.line}` : undefined, fontFamily: font.body, fontSize: strong ? 15 : 14, lineHeight: "21px", fontWeight: strong ? 700 : 500, color: c.ink, textAlign: "right", overflowWrap: "anywhere" }}>
                {v}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Usage bar. Two cells so it renders in Outlook, which ignores most CSS sizing. */
export function Meter({ value, tone = "blue", height = 10 }: { value: number; tone?: "blue" | "orange"; height?: number }) {
  const v = Math.max(0, Math.min(100, value));
  const fill = tone === "orange" ? c.orange : c.blue;
  const cell: CSSProperties = { height, fontSize: 0, lineHeight: 0, msoLineHeightRule: "exactly" } as CSSProperties;
  return (
    <table {...tableProps} style={{ borderCollapse: "separate", borderRadius: height, overflow: "hidden" }} className="e-track">
      <tbody>
        <tr>
          {v > 0 && <td {...attrs({ bgcolor: fill })} width={`${v}%`} style={{ ...cell, width: `${v}%`, backgroundColor: fill, borderRadius: v >= 100 ? height : `${height}px 0 0 ${height}px` }}>&nbsp;</td>}
          {v < 100 && <td {...attrs({ bgcolor: c.mistLine })} className="e-track" style={{ ...cell, backgroundColor: c.mistLine, borderRadius: v <= 0 ? height : `0 ${height}px ${height}px 0` }}>&nbsp;</td>}
        </tr>
      </tbody>
    </table>
  );
}

/** Up to three figures in a row (stacked on phones). */
export function Stats({ items, mt = 18 }: { items: { label: string; value: ReactNode; note?: ReactNode }[]; mt?: number }) {
  const w = `${Math.floor(100 / items.length)}%`;
  return (
    <table {...tableProps} style={{ margin: `${mt}px 0 4px`, borderCollapse: "separate" }}>
      <tbody>
        <tr>
          {items.map((s, i) => (
            <td key={i} className={i < items.length - 1 ? "e-stat-gap" : undefined} valign="top" width={w} style={{ width: w, paddingRight: i < items.length - 1 ? 10 : 0 }}>
              <table {...tableProps} style={{ borderCollapse: "separate" }}>
                <tbody>
                  <tr>
                    <td {...attrs({ bgcolor: c.mist })} className="e-mist e-stat" style={{ padding: "14px 16px", backgroundColor: c.mist, border: `1px solid ${c.mistLine}`, borderRadius: 12 }}>
                      <p className="e-muted" style={{ margin: "0 0 2px", fontFamily: font.body, fontSize: 13, lineHeight: "18px", color: c.muted }}>{s.label}</p>
                      <p className="e-ink e-stat-v" style={{ margin: 0, fontFamily: font.display, fontSize: 20, lineHeight: "27px", fontWeight: 800, letterSpacing: "-0.3px", color: c.ink }}>{s.value}</p>
                      {s.note && <p className="e-muted" style={{ margin: "2px 0 0", fontFamily: font.body, fontSize: 13, lineHeight: "18px", color: c.muted }}>{s.note}</p>}
                    </td>
                  </tr>
                </tbody>
              </table>
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}

/** Numbered steps with a tinted number badge. */
export function Steps({ items, mt = 20 }: { items: { title: string; body: ReactNode; /** Wide content (code) shown under the step, full width on phones. */ block?: ReactNode; after?: ReactNode }[]; mt?: number }) {
  return (
    <table {...tableProps} style={{ margin: `${mt}px 0 8px`, borderCollapse: "separate" }}>
      <tbody>
        {items.map((s, i) => [
          <tr key={`s${i}`}>
            <td valign="top" width={44} className="e-stepnum" style={{ width: 44, paddingBottom: !s.block && i < items.length - 1 ? 22 : 0 }}>
              <table {...tableProps} width={28} style={{ borderCollapse: "separate" }}>
                <tbody>
                  <tr>
                    <td {...attrs({ bgcolor: c.mist })} align="center" valign="middle" className="e-mist" height={28} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.mist, border: `1px solid ${c.mistLine}`, fontFamily: font.display, fontSize: 13, fontWeight: 800, lineHeight: "26px", color: c.blue, textAlign: "center" }}>
                      <span className="e-link" style={{ color: c.blue }}>{i + 1}</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </td>
            <td valign="top" style={{ paddingBottom: !s.block && i < items.length - 1 ? 22 : 0 }}>
              <p className="e-ink" style={{ margin: "3px 0 4px", fontFamily: font.body, fontSize: 15, lineHeight: "22px", fontWeight: 600, color: c.ink }}>{s.title}</p>
              <div className="e-body" style={{ margin: 0, fontFamily: font.body, fontSize: 14.5, lineHeight: "23px", color: c.body }}>{s.body}</div>
            </td>
          </tr>,
          s.block ? (
            <tr key={`b${i}`}>
              <td colSpan={2} className="e-blockpad" style={{ paddingLeft: 44, paddingBottom: i < items.length - 1 ? 22 : 0 }}>
                {s.block}
                {s.after && <div className="e-body" style={{ fontFamily: font.body, fontSize: 14.5, lineHeight: "23px", color: c.body }}>{s.after}</div>}
              </td>
            </tr>
          ) : null,
        ])}
      </tbody>
    </table>
  );
}

export function Bullets({ items, mt = 8, mb = 16, marker = "•" }: { items: ReactNode[]; mt?: number; mb?: number; marker?: string }) {
  return (
    <table {...tableProps} style={{ margin: `${mt}px 0 ${mb}px`, borderCollapse: "separate" }}>
      <tbody>
        {items.map((it, i) => (
          <tr key={i}>
            <td valign="top" width={20} className="e-muted" style={{ width: 20, paddingBottom: 8, fontFamily: font.body, fontSize: 15, lineHeight: "23px", color: c.faint }}>{marker}</td>
            <td valign="top" className="e-body" style={{ paddingBottom: 8, fontFamily: font.body, fontSize: 14.5, lineHeight: "23px", color: c.body }}>{it}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A timeline (dates down the left). */
export function Timeline({ items, mt = 12 }: { items: { when: string; what: ReactNode; strong?: boolean }[]; mt?: number }) {
  return (
    <table {...tableProps} style={{ margin: `${mt}px 0 16px`, borderCollapse: "separate" }}>
      <tbody>
        {items.map((it, i) => (
          <tr key={i}>
            <td valign="top" width={22} style={{ width: 22, paddingTop: 7 }}>
              <table {...tableProps} width={10} style={{ borderCollapse: "separate" }}>
                <tbody>
                  <tr>
                    <td {...attrs({ bgcolor: it.strong ? c.orange : c.blue })} height={10} style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: it.strong ? c.orange : c.blue, fontSize: 0, lineHeight: 0 }}>&nbsp;</td>
                  </tr>
                </tbody>
              </table>
            </td>
            <td valign="top" width={116} className="e-ink e-tl-when" style={{ width: 116, paddingRight: 12, whiteSpace: "nowrap", paddingBottom: 12, fontFamily: font.body, fontSize: 14.5, lineHeight: "23px", fontWeight: 600, color: c.ink }}>{it.when}</td>
            <td valign="top" className="e-body" style={{ paddingBottom: 12, fontFamily: font.body, fontSize: 14.5, lineHeight: "23px", color: c.body }}>{it.what}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Code({ children, mt = 12, mb = 12 }: { children: string; mt?: number; mb?: number }) {
  return (
    <table {...tableProps} style={{ margin: `${mt}px 0 ${mb}px`, borderCollapse: "separate", tableLayout: "fixed" }}>
      <tbody>
        <tr>
          <td {...attrs({ bgcolor: c.codeBg })} className="e-codecell" style={{ padding: "16px 18px", backgroundColor: c.codeBg, border: `1px solid ${c.codeBg}`, borderRadius: 12 }}>
            <pre className="e-pre" style={{ margin: 0, fontFamily: font.mono, fontSize: 12.5, lineHeight: "20px", color: c.codeInk, whiteSpace: "pre-wrap", wordBreak: "break-word", overflowWrap: "anywhere" } as CSSProperties}>{children}</pre>
          </td>
        </tr>
      </tbody>
    </table>
  );
}

/** One-time code, large and spaced, selectable as plain digits. */
export function OneTimeCode({ code }: { code: string }) {
  return (
    <Panel tone="mist" pad="22px 16px" mt={22} mb={6}>
      <p className="e-ink e-code" style={{ margin: 0, textAlign: "center", fontFamily: font.mono, fontSize: 34, lineHeight: "42px", fontWeight: 700, letterSpacing: "12px", color: c.ink }}>
        {code}
      </p>
    </Panel>
  );
}

/** A big money figure with a caption, for receipts and summaries. */
export function Amount({ value, caption }: { value: string; caption: ReactNode }) {
  return (
    <>
      <p className="e-ink e-big" style={{ margin: "6px 0 2px", fontFamily: font.display, fontSize: 36, lineHeight: "42px", fontWeight: 800, letterSpacing: "-1px", color: c.ink }}>{value}</p>
      <p className="e-muted" style={{ margin: "0 0 8px", fontFamily: font.body, fontSize: 14, lineHeight: "21px", color: c.muted }}>{caption}</p>
    </>
  );
}

/** One of the choices in an upgrade decision. */
export function Option({ label, title, children, action, tone = "plain", tag }: { label: string; title: string; children: ReactNode; action?: { href: string; label: string; variant?: "primary" | "secondary" }; tone?: "plain" | "mist"; tag?: string }) {
  const t = toneStyle[tone];
  return (
    <table {...tableProps} style={{ margin: "0 0 12px", borderCollapse: "separate" }}>
      <tbody>
        <tr>
          <td {...attrs({ bgcolor: t.bg })} className={t.cls} style={{ padding: "20px 22px", backgroundColor: t.bg, border: `1px solid ${tone === "mist" ? c.mistLine : c.line}`, borderRadius: 14 }}>
            <p className="e-muted" style={{ margin: "0 0 4px", fontFamily: font.body, fontSize: 12.5, lineHeight: "18px", fontWeight: 600, letterSpacing: "0.6px", textTransform: "uppercase", color: c.muted }}>
              {label}
              {tag && <span className="e-link" style={{ color: c.blue, letterSpacing: "0.2px", textTransform: "none", fontWeight: 600 }}>&nbsp;&nbsp;·&nbsp;&nbsp;{tag}</span>}
            </p>
            <p className="e-ink" style={{ margin: "0 0 6px", fontFamily: font.display, fontSize: 18, lineHeight: "25px", fontWeight: 800, letterSpacing: "-0.2px", color: c.ink }}>{title}</p>
            <div className="e-body" style={{ fontFamily: font.body, fontSize: 14.5, lineHeight: "23px", color: c.body }}>{children}</div>
            {action && (
              <table {...tableProps} width="auto" style={{ marginTop: 16, borderCollapse: "separate" }} className="e-full">
                <tbody>
                  <tr>
                    <td>
                      <Button href={action.href} variant={action.variant ?? "primary"}>{action.label}</Button>
                    </td>
                  </tr>
                </tbody>
              </table>
            )}
          </td>
        </tr>
      </tbody>
    </table>
  );
}

/** Two side-by-side cards on desktop, stacked on phones. */
export function Pair({ left, right, mt = 12 }: { left: ReactNode; right: ReactNode; mt?: number }) {
  return (
    <table {...tableProps} style={{ margin: `${mt}px 0 8px`, borderCollapse: "separate" }}>
      <tbody>
        <tr>
          <td className="e-stack e-stack-gap" valign="top" width="50%" style={{ width: "50%", paddingRight: 6 }}>{left}</td>
          <td className="e-stack" valign="top" width="50%" style={{ width: "50%", paddingLeft: 6 }}>{right}</td>
        </tr>
      </tbody>
    </table>
  );
}

/** Small bordered card used inside Pair. */
export function MiniCard({ title, children, link }: { title: string; children: ReactNode; link?: { href: string; label: string } }) {
  return (
    <table {...tableProps} style={{ borderCollapse: "separate" }}>
      <tbody>
        <tr>
          <td className="e-card" style={{ padding: "18px 18px 16px", border: `1px solid ${c.line}`, borderRadius: 14, backgroundColor: c.card }}>
            <p className="e-ink" style={{ margin: "0 0 6px", fontFamily: font.display, fontSize: 16, lineHeight: "22px", fontWeight: 800, letterSpacing: "-0.2px", color: c.ink }}>{title}</p>
            <div className="e-body" style={{ fontFamily: font.body, fontSize: 14, lineHeight: "22px", color: c.body }}>{children}</div>
            {link && (
              <p style={{ margin: "12px 0 0", fontFamily: font.body, fontSize: 14, lineHeight: "20px" }}>
                <A href={link.href}>{link.label}&nbsp;→</A>
              </p>
            )}
          </td>
        </tr>
      </tbody>
    </table>
  );
}

export function Divider({ my = 28 }: { my?: number }) {
  return (
    <table {...tableProps} style={{ margin: `${my}px 0`, borderCollapse: "collapse" }}>
      <tbody>
        <tr>
          <td className="e-line" style={{ borderTop: `1px solid ${c.line}`, fontSize: 0, lineHeight: 0, height: 1 }}>&nbsp;</td>
        </tr>
      </tbody>
    </table>
  );
}

/** A long URL shown as text, for people whose client blocks buttons. Breaks anywhere so it never widens the email. */
export function LinkFallback({ href }: { href: string }) {
  return (
    <P size={13} muted mt={16} mb={0}>
      Button not working? Paste this link into your browser:
      <br />
      <a href={href} target="_blank" rel="noopener" className="e-link" style={{ color: c.blue, wordBreak: "break-all", fontFamily: font.mono, fontSize: 12.5 }}>{href}</a>
    </P>
  );
}
