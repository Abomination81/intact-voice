import type { Metadata } from "next";
import { getContent } from "@/lib/docs/registry";
import { DocArticle } from "@/components/docs/DocArticle";
import { JsonLd, breadcrumbLd } from "@/components/seo/JsonLd";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({ title: "API Reference", description: "Base URL, authentication, request format, versioning and idempotency.", path: "/docs/api", eyebrow: "Docs" });

export default function ApiIntroPage() {
  return <><JsonLd data={breadcrumbLd([{ name: "Docs", path: "/docs" }, { name: "API Reference", path: "/docs/api" }])} /><DocArticle content={getContent("/docs/api")!} title="API Reference" /></>;
}
