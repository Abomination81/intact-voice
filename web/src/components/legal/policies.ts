import { Cookie, FileText, Receipt, ScrollText, ShieldCheck, Waypoints, type LucideIcon } from "lucide-react";

/** Every legal page, in the order the index and the shared legal nav show them. */
export type Policy = { href: string; title: string; short: string; summary: string; updated: string; icon: LucideIcon };

export const LEGAL_UPDATED = "October 6, 2026";

export const policies: Policy[] = [
  { href: "/legal/data", title: "What happens to your text", short: "Your text", icon: Waypoints, updated: LEGAL_UPDATED,
    summary: "A plain-English walk through what happens to text you send, from request to deletion, and what we keep instead." },
  { href: "/legal/terms", title: "Terms of Service", short: "Terms", icon: ScrollText, updated: LEGAL_UPDATED,
    summary: "The contract for using the API and the website: plans, renewals, overage, ownership, scraping and liability." },
  { href: "/legal/privacy", title: "Privacy Policy", short: "Privacy", icon: ShieldCheck, updated: LEGAL_UPDATED,
    summary: "The personal data we collect, why, who processes it, how long we keep it and how to use your rights." },
  { href: "/legal/refunds", title: "Payments and refunds", short: "Refunds", icon: Receipt, updated: LEGAL_UPDATED,
    summary: "All payments are final. What that covers, how cancelling works and how we fix billing mistakes." },
  { href: "/legal/cookies", title: "Cookie Policy", short: "Cookies", icon: Cookie, updated: LEGAL_UPDATED,
    summary: "Every cookie we and our advertising partners set, what each one is for, and how to change your choice." },
  { href: "/legal/acceptable-use", title: "Acceptable Use Policy", short: "Acceptable use", icon: FileText, updated: LEGAL_UPDATED,
    summary: "Who may use the service and what it may not be used for, including academic, student and government use." },
];
