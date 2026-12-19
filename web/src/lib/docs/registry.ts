/**
 * Server-side content registry: maps a docs href to its page content, and builds the search index.
 * Content modules contain JSX (including async server components), so never import this from a client component.
 */
import "server-only";
import { endpoints } from "@/lib/api";
import { docPages, apiHref, endpointGroups } from "./nav";
import type { DocContent } from "./types";
import type { SearchEntry } from "@/components/docs/SearchDialog";
import { quickstart, authentication, creditsAndPricing } from "./content/getting-started";
import { voices, fidelity, detectionSignals, platforms } from "./content/concepts";
import { rewriteBlogPost, asyncJobs, calibrating } from "./content/guides";
import { rateLimits, errors, usageAndBilling, security } from "./content/operations";
import { apiIntro, changelog } from "./content/reference";

const all: DocContent[] = [
  quickstart, authentication, creditsAndPricing,
  voices, fidelity, detectionSignals, platforms,
  rewriteBlogPost, asyncJobs, calibrating,
  rateLimits, errors, usageAndBilling, security,
  apiIntro, changelog,
];

export const contentByHref = new Map(all.map((c) => [c.href, c]));
export const getContent = (href: string) => contentByHref.get(href);

/** Pages served by the /docs/[...slug] catch-all (everything except routes that have their own folder). */
export const catchAllSlugs = all
  .map((c) => c.href)
  .filter((h) => h !== "/docs/api" && h !== "/docs/changelog")
  .map((h) => h.replace(/^\/docs\//, "").split("/"));

export function buildSearchIndex(): SearchEntry[] {
  const out: SearchEntry[] = [];
  for (const p of docPages) {
    const c = contentByHref.get(p.href);
    out.push({ kind: "page", href: p.href, title: p.title, group: p.group, text: [p.description, c?.keywords].filter(Boolean).join(" ") });
    for (const s of c?.sections ?? []) {
      out.push({ kind: "section", href: `${p.href}#${s.id}`, title: s.title, group: p.group, parent: p.title, text: s.keywords });
    }
  }
  for (const g of endpointGroups) {
    for (const e of endpoints.filter((x) => x.group === g)) {
      out.push({
        kind: "endpoint", href: apiHref(e), title: e.title, group: e.group, method: e.method, path: e.path,
        text: [e.summary, ...(e.body ?? []).map((f) => f.name), ...(e.query ?? []).map((f) => f.name)].join(" "),
      });
    }
  }
  return out;
}
