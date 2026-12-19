import type { Metadata } from "next";
import { brand } from "@/lib/brand";
import { pageMeta } from "@/lib/seo";
import { LegalDoc } from "@/components/legal/LegalDoc";
import { LEGAL_UPDATED } from "@/components/legal/policies";
import { refunds } from "@/components/legal/refunds";

export const metadata: Metadata = pageMeta({
  title: "Payments and refunds",
  path: "/legal/refunds",
  description: `All ${brand.name} payments are final. What that covers, how cancelling works and how we fix billing mistakes.`,
});

export default function RefundsPage() {
  return (
    <LegalDoc href="/legal/refunds" title="Payments and refunds" updated={LEGAL_UPDATED} clauses={refunds}
      summary={
        <ul>
          <li>All payments are final. No refunds for unused words, partial periods or downgrades, except where the law requires it.</li>
          <li>Plans renew automatically. Cancel anytime in Billing; you keep access until the end of the period you paid for and aren&apos;t charged again.</li>
          <li>If we charge you by mistake, we put it right.</li>
        </ul>
      }
    />
  );
}
