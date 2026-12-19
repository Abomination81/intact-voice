import type { Metadata } from "next";
import { brand } from "@/lib/brand";
import { pageMeta } from "@/lib/seo";
import { LegalDoc } from "@/components/legal/LegalDoc";
import { LEGAL_UPDATED } from "@/components/legal/policies";
import { cookies } from "@/components/legal/cookies";

export const metadata: Metadata = pageMeta({
  title: "Cookie Policy",
  path: "/legal/cookies",
  description: `Every cookie ${brand.name} and its advertising partners set, what each is for, and how to change your choice.`,
});

export default function CookiesPage() {
  return (
    <LegalDoc href="/legal/cookies" title="Cookie Policy" updated={LEGAL_UPDATED} clauses={cookies}
      summary={
        <ul>
          <li>One cookie remembers your choice, and browser storage keeps you signed in to the dashboard.</li>
          <li>Analytics and advertising cookies load only on marketing pages, only if you allow them.</li>
          <li>Nothing optional ever loads in the dashboard or the documentation.</li>
        </ul>
      }
    />
  );
}
