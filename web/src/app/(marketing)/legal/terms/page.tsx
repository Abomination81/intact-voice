import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/lib/brand";
import { pageMeta } from "@/lib/seo";
import { LegalDoc } from "@/components/legal/LegalDoc";
import { LEGAL_UPDATED } from "@/components/legal/policies";
import { terms } from "@/components/legal/terms";

export const metadata: Metadata = pageMeta({
  title: "Terms of Service",
  path: "/legal/terms",
  description: `The contract for using ${brand.name}: plans, renewals, overage, ownership of your content, scraping and liability.`,
});

export default function TermsPage() {
  return (
    <LegalDoc href="/legal/terms" title="Terms of Service" updated={LEGAL_UPDATED} clauses={terms}
      summary={
        <ul>
          <li>For people 18 and over using {brand.name} for work or publishing. Not for students, schools or governments.</li>
          <li>Plans renew automatically. Cancel anytime in Billing; you keep access until the end of the period you paid for.</li>
          <li>All payments are final, except where the law requires a refund. See <Link href="/legal/refunds">Payments and refunds</Link>.</li>
          <li>Overage is off unless you turn it on, and never goes over the monthly cap you set.</li>
          <li>You own what you send and what you get back. Your text is deleted after each job.</li>
          <li>Detection scores are signals, not proof. We don&apos;t promise any third-party detector result.</li>
          <li>Search engines and AI systems may read and cite our public pages. The dashboard and API are off limits to bots, scraping, model training and reverse engineering. <a href="#no-scraping">The rules</a></li>
        </ul>
      }
    />
  );
}
