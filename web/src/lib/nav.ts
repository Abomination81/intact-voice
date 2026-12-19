import { PenLine, ScanSearch, Fingerprint, BookOpen, Braces, ScrollText, FileBarChart, Gauge, Newspaper, Activity, Bot, AppWindow } from "lucide-react";
import { WEB_APP_ON_SALE } from "./plans";

export type NavLink = { href: string; title: string; desc: string; icon: typeof PenLine };
export type MenuId = "products" | "developers" | "resources";

// The web app comes first: it's the everyday product. Its link opens the web app tab on /pricing (the editor itself
// needs an account). Hidden only if WEB_APP_ON_SALE is switched off (lib/plans).
export const productLinks: NavLink[] = [
  ...(WEB_APP_ON_SALE ? [{ href: "/signup", title: "Web app", desc: "Paste a draft, rewrite it in your voice, check it and copy it out.", icon: AppWindow }] : []),
  { href: "/product", title: "Rewrite", desc: "Move drafts toward a writer's habits and phrases. Facts checked.", icon: PenLine },
  { href: "/product#detect", title: "Detect", desc: "Sentence-level AI scores, with recognised patterns named in plain words.", icon: ScanSearch },
  { href: "/product#voices", title: "Voice profiles", desc: "Learn a writer from up to 50 samples, at least 1,200 words in total.", icon: Fingerprint },
];
export const developerLinks: NavLink[] = [
  { href: "/developers", title: "API overview", desc: "Plans, integrations and what you can build.", icon: Gauge },
  { href: "/docs", title: "Documentation", desc: "Guides, concepts and quickstarts.", icon: BookOpen },
  { href: "/docs/api/rewrite", title: "API reference", desc: "Every endpoint, with a live playground.", icon: Braces },
  { href: "/docs/changelog", title: "Changelog", desc: "What shipped, and when.", icon: ScrollText },
];
export const resourceLinks: NavLink[] = [
  { href: "/guides", title: "Guides", desc: "Practical guides to writing that sounds like you.", icon: Newspaper },
  { href: "/guides/writing-guide", title: "Writing guide", desc: "Instructions to give your AI before you rewrite.", icon: Bot },
  { href: "/guides/research", title: "Research", desc: "What published studies measure about AI writing.", icon: FileBarChart },
  { href: "/status", title: "Status", desc: "Service availability and updates.", icon: Activity },
  { href: "/docs/changelog", title: "Changelog", desc: "New endpoints, parameters and models.", icon: ScrollText },
];
export const menus: Record<MenuId, NavLink[]> = { products: productLinks, developers: developerLinks, resources: resourceLinks };

/** Header: four plain links, Sign in, and one Try it free button (2026-10 redesign). */
export const mainNav: { label: string; href: string }[] = [
  { label: "Product", href: "/product" },
  { label: "Pricing", href: "/pricing" },
  { label: "Developers", href: "/developers" },
  { label: "Guides", href: "/guides" },
];

/** Footer columns. Legal pages, Status and company pages are linked here and nowhere else in the chrome. */
export const footerColumns: { h: string; l: [string, string][] }[] = [
  { h: "Product", l: [["How it works", "/product"], ["Detection", "/product#detect"], ["Voices", "/product#voices"], ["Pricing", "/pricing"], ...(WEB_APP_ON_SALE ? [["Web app", "/signup"] as [string, string]] : [])] },
  { h: "Developers", l: [["API", "/developers"], ["Documentation", "/docs"], ["API reference", "/docs/api/rewrite"], ["Changelog", "/docs/changelog"], ["Status", "/status"]] },
  { h: "Learn", l: [["Guides", "/guides"], ["Writing guide", "/guides/writing-guide"], ["Research", "/guides/research"], ["About", "/about"]] },
  { h: "Legal", l: [["Terms", "/legal/terms"], ["Privacy", "/legal/privacy"], ["Payments and refunds", "/legal/refunds"], ["What happens to your text", "/legal/data"], ["Cookies", "/legal/cookies"], ["Acceptable use", "/legal/acceptable-use"]] },
];
