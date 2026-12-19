import Link from "next/link";
import { Coins } from "lucide-react";
import type { Endpoint } from "@/lib/api";
import { samples } from "@/lib/api";
import { Code } from "@/components/code/Code";
import { errorExamples } from "@/lib/docs/api-extras";
import { EndpointBar } from "./Playground";
import { ParamList } from "./ParamList";
import { PageFooter } from "./PageFooter";
import { apiHref } from "@/lib/docs/nav";

const statusText: Record<number, string> = { 200: "OK", 202: "Accepted", 400: "Bad Request", 402: "Payment Required", 403: "Forbidden", 404: "Not Found", 410: "Gone", 422: "Unprocessable Content" };

/** Generated API reference page: params on the left, sticky request/response samples on the right. */
export function ApiPage({ endpoint: e }: { endpoint: Endpoint }) {
  const errs = errorExamples[e.slug] ?? [];
  const responseTabs = [
    e.example.raw !== undefined
      ? { label: String(e.example.status ?? 200), lang: "bash" as const, code: e.example.raw }
      : { label: String(e.example.status ?? 200), lang: "json" as const, code: JSON.stringify(e.example.response, null, 2) },
    ...(e.example.result ? [{ label: "Job result", lang: "json" as const, code: JSON.stringify(e.example.result, null, 2) }] : []),
    ...errs.map((x) => ({ label: x.label, lang: "json" as const, code: JSON.stringify(x.body, null, 2) })),
  ];
  return (
    <div className="px-5 pt-8 pb-20 sm:px-8 lg:px-12 lg:pt-12">
      <div className="grid gap-x-10 gap-y-8 xl:grid-cols-[minmax(0,1fr)_380px] 2xl:grid-cols-[minmax(0,1fr)_440px]">
        <header className="min-w-0 xl:col-start-1 xl:row-start-1">
          <p className="text-[13.5px] font-medium text-[#7fb2ff]">{e.group}</p>
          <h1 className="mt-2 font-display text-[30px] leading-[1.15] font-semibold tracking-[-0.025em] text-night-ink sm:text-[34px]">{e.title}</h1>
          <p className="mt-3 text-[16.5px] leading-relaxed text-night-muted">{e.summary}</p>
          <div className="mt-7"><EndpointBar endpoint={e} /></div>
          <div className="mt-5 flex gap-3 rounded-2xl border border-night-line bg-white/[.02] px-4 py-3 text-[14px] leading-relaxed text-night-ink/75">
            <Coins className="mt-0.5 size-4 shrink-0 text-mixed" strokeWidth={1.75} aria-hidden />
            <p><span className="font-medium text-night-ink">Billing.</span> {e.billing} <Link href="/docs/credits-and-pricing" className="text-[#7fb2ff] hover:underline">Credits &amp; pricing</Link></p>
          </div>
        </header>

        <aside className="min-w-0 xl:col-start-2 xl:row-span-2 xl:row-start-1" aria-label="Examples">
          <div className="space-y-4 xl:sticky xl:top-[145px] xl:max-h-[calc(100dvh-170px)] xl:overflow-y-auto xl:pb-4 [scrollbar-width:thin]">
            <Code id={`req-${e.slug}`} tabs={samples(e)} />
            <Code id={`res-${e.slug}`} title="Response" tabs={responseTabs} />
            <p className="px-1 text-[12px] text-night-muted">
              {responseTabs.map((t) => `${t.label} ${statusText[Number(t.label)] ?? ""}`).join(" · ")}
            </p>
          </div>
        </aside>

        <div className="min-w-0 xl:col-start-1 xl:row-start-2">
          {e.pathParams && <ParamList id="path" title="Path parameters" fields={e.pathParams} />}
          {e.query && <ParamList id="query" title="Query parameters" fields={e.query} />}
          {e.body && <ParamList id="body" title="Body" aside="application/json" fields={e.body} />}
          <ParamList id="response" title="Response" aside={e.responseLabel ?? "200 · application/json"} fields={e.response} nested={e.nested} />

          <section className="mt-12">
            <h2 id="errors" className="border-b border-night-line pb-3 text-[18px] font-semibold text-night-ink">Errors</h2>
            <ul className="mt-4 space-y-2.5 text-[14.5px] text-night-ink/75">
              {[...errs.map((x) => ({ status: x.status, code: (x.body.error as { code: string }).code })), { status: 401, code: "invalid_api_key" }, { status: 429, code: "rate_limited" }]
                .filter((x, i, a) => a.findIndex((y) => y.code === x.code) === i)
                .map((x) => (
                  <li key={x.code} className="flex items-center gap-3">
                    <span className="w-9 font-mono text-[13px] text-night-muted">{x.status}</span>
                    <Link href={`/docs/errors#${x.code}`} className="font-mono text-[13.5px] text-[#8fbcff] hover:underline">{x.code}</Link>
                  </li>
                ))}
            </ul>
          </section>

          <PageFooter href={apiHref(e)} />
        </div>
      </div>
    </div>
  );
}
