import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { catchAllSlugs, getContent } from "@/lib/docs/registry";
import { metaFor } from "@/lib/docs/nav";
import { DocArticle } from "@/components/docs/DocArticle";
import { JsonLd, breadcrumbLd } from "@/components/seo/JsonLd";
import { pageMeta } from "@/lib/seo";

type Props = { params: Promise<{ slug: string[] }> };


export function generateStaticParams() {
  return catchAllSlugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const meta = metaFor(`/docs/${slug.join("/")}`);
  return meta ? pageMeta({ title: meta.title, description: meta.description, path: meta.href, eyebrow: "Docs" }) : {};
}

export default async function DocPage({ params }: Props) {
  const { slug } = await params;
  const content = getContent(`/docs/${slug.join("/")}`);
  if (!content) notFound();
  const meta = metaFor(content.href);
  return (
    <>
      <JsonLd data={breadcrumbLd([{ name: "Docs", path: "/docs" }, { name: meta?.title ?? content.href, path: content.href }])} />
      <DocArticle content={content} />
    </>
  );
}
