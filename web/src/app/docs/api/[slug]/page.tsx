import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { endpoints, getEndpoint } from "@/lib/api";
import { ApiPage } from "@/components/docs/ApiPage";
import { JsonLd, breadcrumbLd } from "@/components/seo/JsonLd";
import { apiHref } from "@/lib/docs/nav";
import { pageMeta } from "@/lib/seo";

type Props = { params: Promise<{ slug: string }> };

/** Search-result description: whole sentences from the endpoint summary, kept to 160 characters. */
function metaDescription(summary: string, max = 160) {
  const sentences = summary.match(/[^.!?]+[.!?]+(\s|$)/g)?.map((s) => s.trim()) ?? [summary];
  let out = "";
  for (const s of sentences) {
    if ((out ? `${out} ${s}` : s).length > max) break;
    out = out ? `${out} ${s}` : s;
  }
  if (out) return out;
  const cut = summary.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

export function generateStaticParams() {
  return endpoints.map((e) => ({ slug: e.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const e = getEndpoint(slug);
  return e ? pageMeta({ title: `${e.method} ${e.path} · ${e.title}`, description: metaDescription(e.summary), path: apiHref(e), eyebrow: "API reference", og: { title: e.title } }) : {};
}

export default async function EndpointPage({ params }: Props) {
  const { slug } = await params;
  const endpoint = getEndpoint(slug);
  if (!endpoint) notFound();
  return (
    <>
      <JsonLd data={breadcrumbLd([{ name: "Docs", path: "/docs" }, { name: "API Reference", path: "/docs/api" }, { name: endpoint.title, path: apiHref(endpoint) }])} />
      <ApiPage endpoint={endpoint} />
    </>
  );
}
