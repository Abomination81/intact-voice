import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/lib/brand";
import { pageMeta } from "@/lib/seo";
import { LegalDoc } from "@/components/legal/LegalDoc";
import { LEGAL_UPDATED } from "@/components/legal/policies";
import { privacy } from "@/components/legal/privacy";

export const metadata: Metadata = pageMeta({
  title: "Privacy Policy",
  path: "/legal/privacy",
  description: `The personal data ${brand.name} collects, why, who processes it, how long we keep it, and your rights.`,
});

export default function PrivacyPage() {
  return (
    <LegalDoc href="/legal/privacy" title="Privacy Policy" updated={LEGAL_UPDATED} clauses={privacy}
      summary={
        <ul>
          <li>Your text is used to run the job and deleted when processing finishes. Results are deleted once delivered. <Link href="/legal/data">See what happens to your text.</Link></li>
          <li>Rewrites use an AI language-model provider&apos;s API with storage off. It may keep request data for up to 30 days for abuse monitoring under its own terms.</li>
          <li>We keep what an account needs: your details, billing records (held by our payment processor), usage records without text, hashed API keys and the voice profiles you create.</li>
          <li>We never sell or share your content, and we don&apos;t train models on it.</li>
          <li>Analytics and advertising tags run on marketing pages only, and only if you allow them. <a href="#your-choices">Your privacy choices</a></li>
        </ul>
      }
    />
  );
}
