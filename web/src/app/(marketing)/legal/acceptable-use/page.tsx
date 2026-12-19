import type { Metadata } from "next";
import { brand } from "@/lib/brand";
import { pageMeta } from "@/lib/seo";
import { aup, AUP_UPDATED } from "@/components/legal/aup";
import { LegalDoc } from "@/components/legal/LegalDoc";

export const metadata: Metadata = pageMeta({
  title: "Acceptable Use Policy",
  path: "/legal/acceptable-use",
  description: `What ${brand.name} may and may not be used for, including the prohibition on academic, student and government use.`,
});

export default function AcceptableUsePage() {
  return (
    <LegalDoc
      href="/legal/acceptable-use"
      title="Acceptable Use Policy"
      updated={AUP_UPDATED}
      clauses={aup}
      summary={
        <ul>
          <li>{brand.name} is for businesses and professionals producing commercial and editorial content.</li>
          <li>Students, schools and universities, and anything submitted for coursework, exams or other assessment, are not allowed.</li>
          <li>Government bodies may not use it, and no one may use it to get around a government, regulatory or licensing requirement.</li>
          <li>Review every output before you use it.</li>
          <li>Scores are signals, not proof. We don&apos;t guarantee how any third-party detector will score your text.</li>
          <li>Breaking these rules can end your account without a refund.</li>
        </ul>
      }
    />
  );
}
