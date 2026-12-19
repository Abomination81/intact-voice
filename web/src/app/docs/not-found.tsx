import Link from "next/link";
import { SearchTrigger } from "@/components/docs/SearchTrigger";

export default function DocsNotFound() {
  return (
    <div className="px-5 pt-20 pb-24 sm:px-8 lg:px-12">
      <div className="mx-auto max-w-[560px] text-center">
        <p className="font-mono text-[13px] text-[#7fb2ff]">404 · not_found</p>
        <h1 className="mt-3 font-display text-[32px] font-semibold tracking-[-0.025em] text-night-ink">This page doesn&apos;t exist</h1>
        <p className="mt-3 text-[16px] leading-relaxed text-night-muted">It may have moved when the docs were reorganised. Search, or start from the overview.</p>
        <div className="mt-8 flex justify-center"><SearchTrigger /></div>
        <Link href="/docs" className="mt-6 inline-block text-[14.5px] font-medium text-[#8fbcff] hover:underline">Back to the overview</Link>
      </div>
    </div>
  );
}
