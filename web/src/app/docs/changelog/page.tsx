import type { Metadata } from "next";
import { getContent } from "@/lib/docs/registry";
import { DocArticle } from "@/components/docs/DocArticle";
import { JsonLd, breadcrumbLd } from "@/components/seo/JsonLd";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({ title: "Changelog", description: "New endpoints, parameters and model versions, newest first.", path: "/docs/changelog", eyebrow: "Docs" });

export default function ChangelogPage() {
  return <><JsonLd data={breadcrumbLd([{ name: "Docs", path: "/docs" }, { name: "Changelog", path: "/docs/changelog" }])} /><DocArticle content={getContent("/docs/changelog")!} eyebrow="Updates" /></>;
}
