import { metaFor } from "@/lib/docs/nav";
import type { DocContent } from "@/lib/docs/types";
import { H2, prose } from "./Blocks";
import { Toc } from "./Toc";
import { PageFooter } from "./PageFooter";
import { cn } from "@/lib/cn";

/** Standard guide page: eyebrow + title + description, sections with anchored headings, TOC on the right. */
export function DocArticle({ content, children, eyebrow, title, description, aside }: {
  content: DocContent; children?: React.ReactNode; eyebrow?: string; title?: string; description?: string; aside?: React.ReactNode;
}) {
  const meta = metaFor(content.href);
  const toc = content.sections.map((s) => ({ id: s.id, title: s.title, level: s.level ?? 2 }));
  return (
    <div className="flex gap-12 px-5 pt-8 pb-20 sm:px-8 lg:px-12 lg:pt-12 xl:pr-8">
      <article className="mx-auto min-w-0 max-w-[740px] flex-1 xl:mx-0">
        <header className="mb-8">
          <p className="text-[13.5px] font-medium text-[#7fb2ff]">{eyebrow ?? meta?.group}</p>
          <h1 className="mt-2 font-display text-[30px] leading-[1.15] font-semibold tracking-[-0.025em] text-night-ink sm:text-[34px]">{title ?? meta?.title}</h1>
          {(description ?? meta?.description) && <p className="mt-3 text-[17px] leading-relaxed text-night-muted">{description ?? meta?.description}</p>}
        </header>
        <div className={cn(prose, "[&>section:first-child>h2]:mt-2")}>
          {content.intro}
          {content.sections.map((s) => (
            <section key={s.id}>
              <H2 id={s.id} level={s.level}>{s.title}</H2>
              {s.body}
            </section>
          ))}
          {children}
        </div>
        <PageFooter href={content.href} />
      </article>
      <aside className="hidden w-[220px] shrink-0 xl:block">
        <div className={cn("sticky top-[145px] max-h-[calc(100dvh-170px)] overflow-y-auto pb-8")}>
          <Toc items={toc} />
          {aside}
        </div>
      </aside>
    </div>
  );
}
