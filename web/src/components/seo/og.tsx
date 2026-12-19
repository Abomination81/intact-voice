import { ImageResponse } from "next/og";
import { brand } from "@/lib/brand";

/** Shared Open Graph / Twitter card generator: flat white card with an ink navy Manrope ExtraBold headline. */
export const ogSize = { width: 1200, height: 630 };
export const ogContentType = "image/png";

const NAVY = "#0B1B3F";
const BLUE = "#2B5BFF";
const MUTED = "#4A5468";
const CAPTION = "#6E6E73";
const WAVE = "M-8 32 C-2.7 17 2.7 17 8 32 C13.3 47 18.7 47 24 32 C29.3 17 34.7 17 40 32 C45.3 47 50.7 47 56 32 C61.3 17 66.7 17 72 32";

/** Manrope from Google Fonts (TTF, subset to the text drawn). Falls back to the built-in font if offline. */
async function manrope(weight: 600 | 800, text: string): Promise<ArrayBuffer | null> {
  try {
    const css = await fetch(
      `https://fonts.googleapis.com/css2?family=Manrope:wght@${weight}&text=${encodeURIComponent(text)}`,
      { cache: "force-cache" },
    ).then((r) => (r.ok ? r.text() : ""));
    const url = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
    if (!url) return null;
    const res = await fetch(url, { cache: "force-cache" });
    return res.ok ? await res.arrayBuffer() : null;
  } catch {
    return null;
  }
}

/** `accent` is accepted for older callers and ignored: the headline is drawn in one color. */
export async function ogImage({ eyebrow, title, subtitle }: { eyebrow?: string; title: string; accent?: string; subtitle?: string }) {
  const host = brand.domain;
  const text = `${brand.name}${eyebrow ?? ""}${title}${subtitle ?? ""}${host}Less like AI. More like you.`;
  const [bold, semi] = await Promise.all([manrope(800, text), manrope(600, text)]);
  const fonts = [
    ...(bold ? [{ name: "Manrope", data: bold, weight: 800 as const, style: "normal" as const }] : []),
    ...(semi ? [{ name: "Manrope", data: semi, weight: 600 as const, style: "normal" as const }] : []),
  ];
  const titleSize = title.length > 64 ? 60 : title.length > 40 ? 70 : 82;

  return new ImageResponse(
    (
      <div style={{
        width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between",
        padding: "64px 72px", background: "#FFFFFF", color: NAVY, ...(fonts.length ? { fontFamily: "Manrope" } : {}),
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ width: 56, height: 56, borderRadius: 14, background: BLUE, display: "flex", overflow: "hidden" }}>
            <svg width="56" height="56" viewBox="0 0 64 64"><path d={WAVE} fill="none" stroke="#fff" strokeWidth="6" /></svg>
          </div>
          <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: -1.2 }}>{brand.name}</div>
          {eyebrow && (
            <div style={{ marginLeft: 14, display: "flex", padding: "8px 18px", borderRadius: 9999, fontSize: 22, fontWeight: 600,
              color: MUTED, background: "#F5F5F7", border: "1px solid #E5E5EA" }}>{eyebrow}</div>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", maxWidth: 1060 }}>
          <div style={{ display: "flex", flexWrap: "wrap", fontSize: titleSize, fontWeight: 800, lineHeight: 1.04, letterSpacing: -2.6 }}>
            {title.split(" ").map((w, i) => (
              <span key={i} style={{ marginRight: "0.24em" }}>{w}</span>
            ))}
          </div>
          {subtitle && <div style={{ marginTop: 26, fontSize: 30, fontWeight: 600, lineHeight: 1.35, color: MUTED, maxWidth: 940 }}>{subtitle}</div>}
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 22, fontWeight: 600, color: CAPTION,
          borderTop: "1px solid #E5E5EA", paddingTop: 24 }}>
          <div style={{ display: "flex" }}>{host}</div>
          <div style={{ display: "flex" }}>Less like AI. More like you.</div>
        </div>
      </div>
    ),
    { ...ogSize, fonts: fonts.length ? fonts : undefined },
  );
}
