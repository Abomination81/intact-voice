import type { Metadata } from "next";
import { brand } from "@/lib/brand";
import { buildSearchIndex } from "@/lib/docs/registry";
import { TopBar } from "@/components/docs/TopBar";
import { Sidebar } from "@/components/docs/Sidebar";

export const metadata: Metadata = {
  title: { default: `${brand.name} Docs`, template: `%s · ${brand.name} Docs` },
  description: `Guides and API reference for the ${brand.name} Rewrite and Detect APIs.`,
};

/** Docs shell: dark Mintlify-style chrome. Deliberately does not use the marketing Nav/Footer. */
export default function DocsLayout({ children }: { children: React.ReactNode }) {
  const index = buildSearchIndex();
  return (
    <div className="min-h-screen bg-night text-night-ink [color-scheme:dark] selection:bg-accent/40">
      {/* Scoped to the docs subtree: dark page background (no white overscroll) and anchor offset under the sticky header. */}
      <style>{`html,body{background:#0b0c10}html{scroll-padding-top:160px}@media (min-width:1024px){html{scroll-padding-top:128px}}`}</style>
      <TopBar index={index} />
      <div className="relative mx-auto flex max-w-[1480px]">
        <aside className="sticky top-[113px] hidden h-[calc(100dvh-113px)] w-[272px] shrink-0 overflow-y-auto overscroll-contain border-r border-night-line px-4 pt-8 [scrollbar-width:thin] lg:block">
          <Sidebar />
        </aside>
        <main id="docs-main" className="relative min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
