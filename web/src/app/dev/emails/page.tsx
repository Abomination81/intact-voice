import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { brand } from "@/lib/brand";
import { CATEGORIES } from "@/emails/components/define";
import { demoEntries, type TemplateId } from "@/lib/email/registry";
import { localizeAssets, renderEmail } from "@/lib/email/render";
import { sender } from "@/lib/email/send";
import { EmailPreview, type PreviewEntry } from "./EmailPreview";

export const metadata: Metadata = {
  title: "Email previews",
  robots: { index: false, follow: false },
};

/** Dev-only gallery of every transactional email, rendered with demo props. */
export default async function EmailsPage({ searchParams }: PageProps<"/dev/emails">) {
  if (process.env.NODE_ENV === "production") notFound();
  const { e, d, s, f } = await searchParams;
  const origin = `https://${brand.domain}`;

  const entries: PreviewEntry[] = await Promise.all(
    demoEntries().map(async (demo) => {
      const r = await renderEmail(demo.id as TemplateId, demo.props as never);
      return {
        key: demo.key,
        id: demo.id,
        name: demo.name,
        variant: demo.variant,
        category: demo.category,
        trigger: demo.trigger,
        to: (demo.props as { email: string }).email,
        subject: r.subject,
        preheader: r.preheader,
        html: localizeAssets(r.html, origin),
        text: r.text,
        bytes: r.html.length,
      };
    }),
  );

  const initial = typeof e === "string" && entries.some((x) => x.key === e) ? e : "usage-100--api";
  const view = { device: d === "mobile" ? "mobile" : "desktop", scheme: s === "dark" ? "dark" : "light", format: f === "text" ? "text" : "html" } as const;
  return <EmailPreview entries={entries} categories={CATEGORIES} initial={initial} view={view} from={sender.from} templateCount={new Set(entries.map((x) => x.id)).size} />;
}
