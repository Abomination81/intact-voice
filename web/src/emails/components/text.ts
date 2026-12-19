/**
 * Plain-text versions. Written by hand per template (not scraped from the HTML) so they read well on
 * their own: short lines, labelled links, no layout leftovers.
 */
import { brand } from "@/lib/brand";
import { footerDataLine, footerLinks, footerReason, legalAddress, legalName, type FooterOptions } from "./Layout";

type Part = string | false | null | undefined | Part[];

const flat = (parts: Part[]): string[] =>
  parts.flatMap((p) => (Array.isArray(p) ? [flat(p).join("\n")] : p ? [p] : []));

/** Label: value lines. */
export const rows = (r: [string, string][]) => r.map(([k, v]) => `${k}: ${v}`).join("\n");
export const list = (items: string[], marker = "-") => items.map((i) => `${marker} ${i}`).join("\n");
export const steps = (items: { title: string; body: string }[]) => items.map((s, i) => `${i + 1}. ${s.title}\n   ${s.body}`).join("\n\n");
export const link = (label: string, href: string) => `${label}:\n${href}`;
export const heading = (s: string) => `${s.toUpperCase()}\n${"-".repeat(Math.min(s.length, 60))}`;

export function textFooter(o: FooterOptions) {
  return [
    "--",
    footerDataLine,
    `Questions? Write to ${brand.supportEmail}.`,
    "",
    ...footerLinks(o).map((l) => `${l.label}: ${l.href}`),
    "",
    footerReason(o),
    `© ${new Date().getUTCFullYear()} ${legalName()}`,
    ...(legalAddress() ? [legalAddress()] : []),
  ].join("\n");
}

/** Joins blocks with blank lines and appends the footer. */
export function textEmail(parts: Part[], footer: FooterOptions) {
  return `${flat(parts).join("\n\n")}\n\n${textFooter(footer)}\n`;
}
