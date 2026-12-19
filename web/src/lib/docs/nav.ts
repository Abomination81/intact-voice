/**
 * Docs navigation registry: tabs, sidebar groups and page metadata (title, description, icon).
 * Safe to import from client components (no JSX, no server-only code). Page *content* lives in
 * ./content and is resolved server-side through ./registry.
 */
import {
  BookOpen, Rocket, KeyRound, Coins, FingerprintPattern, ShieldCheck, ScanSearch, LayoutTemplate,
  FileText, Webhook, SlidersHorizontal, Gauge, OctagonAlert, Receipt, Lock, Braces, ScrollText, type LucideIcon,
} from "lucide-react";
import { endpoints, type Endpoint } from "@/lib/api";

export type TabId = "guides" | "api" | "changelog";
export type Method = Endpoint["method"];

export type DocMeta = { href: string; title: string; description: string; icon: LucideIcon; group: string; tab: TabId };
export type SidebarItem = { href: string; title: string; icon?: LucideIcon; method?: Method };
export type SidebarGroup = { title: string; items: SidebarItem[] };

export const tabs: { id: TabId; label: string; href: string }[] = [
  { id: "guides", label: "Guides", href: "/docs" },
  { id: "api", label: "API Reference", href: "/docs/api" },
  { id: "changelog", label: "Changelog", href: "/docs/changelog" },
];

const g = (group: string, tab: TabId, items: Omit<DocMeta, "group" | "tab">[]): DocMeta[] => items.map((i) => ({ ...i, group, tab }));

/** Every hand-written page, in reading order. */
export const docPages: DocMeta[] = [
  ...g("Getting started", "guides", [
    { href: "/docs", title: "Overview", icon: BookOpen, description: "Move drafts toward a writer's habits and phrases with the facts checked, and score AI-likelihood with the patterns behind it named." },
    { href: "/docs/quickstart", title: "Quickstart", icon: Rocket, description: "Make your first rewrite and detection call in under five minutes." },
    { href: "/docs/authentication", title: "Authentication", icon: KeyRound, description: "API keys, live and test modes, scopes and safe rotation." },
    { href: "/docs/credits-and-pricing", title: "Plans & billing", icon: Coins, description: "How words are counted, what each API plan includes, annual billing and pay as you go." },
  ]),
  ...g("Core concepts", "guides", [
    { href: "/docs/concepts/voices", title: "Voices", icon: FingerprintPattern, description: "Voice profiles learned from 2 to 50 samples (1,200+ words): what they measure and how to build a good one." },
    { href: "/docs/concepts/fidelity", title: "Fidelity checks", icon: ShieldCheck, description: "How numbers, units, dates and links are checked in code, names and claims by a model review, and why strict mode fails closed." },
    { href: "/docs/concepts/detection-signals", title: "Detection signals", icon: ScanSearch, description: "What the Detect API measures, how confidence works, and why scores are signals rather than verdicts." },
    { href: "/docs/concepts/platforms", title: "Platforms", icon: LayoutTemplate, description: "Presets for blog, X, threads, LinkedIn and email: what each one changes." },
  ]),
  ...g("Guides", "guides", [
    { href: "/docs/guides/rewrite-a-blog-post", title: "Rewrite a blog post end-to-end", icon: FileText, description: "From draft to published post: voice, baseline detection, rewrite, fidelity handling and review." },
    { href: "/docs/guides/async-jobs-and-webhooks", title: "Async jobs & webhooks", icon: Webhook, description: "Run long rewrites in the background and verify signed webhook deliveries." },
    { href: "/docs/guides/calibrating-detection", title: "Calibrating detection to a writer", icon: SlidersHorizontal, description: "Score text relative to a known writer's own baseline instead of a population average." },
  ]),
  ...g("Operations", "guides", [
    { href: "/docs/rate-limits", title: "Rate limits", icon: Gauge, description: "Per-key limits by plan (60, 180 or 600 requests a minute), concurrency and word throughput, and how to back off." },
    { href: "/docs/errors", title: "Errors", icon: OctagonAlert, description: "Every error code the API returns, what causes it and what to do next." },
    { href: "/docs/usage-and-billing", title: "Usage & billing", icon: Receipt, description: "Read usage by day, endpoint or key, and understand what appears on your invoice." },
    { href: "/docs/security", title: "Security & data retention", icon: Lock, description: "What we keep (metadata), what we delete and when, training policy and compliance notes." },
  ]),
  ...g("API Reference", "api", [
    { href: "/docs/api", title: "Introduction", icon: Braces, description: "Base URL, authentication, request format, versioning and idempotency." },
  ]),
  ...g("Updates", "changelog", [
    { href: "/docs/changelog", title: "Changelog", icon: ScrollText, description: "New endpoints, parameters and model versions, newest first." },
  ]),
];

export const endpointGroups: Endpoint["group"][] = ["Rewrite", "Detect", "Voices", "Jobs", "Usage"];
export const apiHref = (e: Endpoint) => `/docs/api/${e.slug}`;
const orderedEndpoints = endpointGroups.flatMap((grp) => endpoints.filter((e) => e.group === grp));

const pagesFor = (tab: TabId) => docPages.filter((p) => p.tab === tab);
function groupsFrom(pages: DocMeta[]): SidebarGroup[] {
  const out: SidebarGroup[] = [];
  for (const p of pages) {
    let grp = out.find((x) => x.title === p.group);
    if (!grp) out.push((grp = { title: p.group, items: [] }));
    grp.items.push({ href: p.href, title: p.title, icon: p.icon });
  }
  return out;
}

export const sidebar: Record<TabId, SidebarGroup[]> = {
  guides: groupsFrom(pagesFor("guides")),
  api: [
    ...groupsFrom(pagesFor("api")),
    ...endpointGroups.map((grp) => ({
      title: grp,
      items: endpoints.filter((e) => e.group === grp).map((e) => ({ href: apiHref(e), title: e.title, method: e.method })),
    })),
  ],
  changelog: groupsFrom(pagesFor("changelog")),
};

export function tabFor(pathname: string): TabId {
  if (pathname.startsWith("/docs/api")) return "api";
  if (pathname.startsWith("/docs/changelog")) return "changelog";
  return "guides";
}

/** Reading order for prev/next links within a tab. */
export function flatOrder(tab: TabId): { href: string; title: string; group: string }[] {
  const pages = pagesFor(tab).map((p) => ({ href: p.href, title: p.title, group: p.group }));
  if (tab !== "api") return pages;
  return [...pages, ...orderedEndpoints.map((e) => ({ href: apiHref(e), title: e.title, group: e.group }))];
}

export function neighbours(href: string) {
  const list = flatOrder(tabFor(href));
  const i = list.findIndex((x) => x.href === href);
  return { prev: i > 0 ? list[i - 1] : undefined, next: i >= 0 && i < list.length - 1 ? list[i + 1] : undefined };
}

export const metaFor = (href: string) => docPages.find((p) => p.href === href);

/** Section label shown above a page title and in the mobile breadcrumb. */
export function locate(pathname: string): { group: string; title: string } | undefined {
  const page = metaFor(pathname);
  if (page) return { group: page.group, title: page.title };
  const e = orderedEndpoints.find((x) => apiHref(x) === pathname);
  return e ? { group: e.group, title: e.title } : undefined;
}
