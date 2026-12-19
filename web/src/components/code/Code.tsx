import { highlight, type Lang } from "./highlight";
import { CodeTabs } from "./CodeTabs";

/** Server wrapper: highlights each tab, then hands HTML to the client tab switcher. */
export async function Code({ tabs, title, tone = "dark", className, id }: {
  tabs: { label: string; lang: Lang; code: string }[]; title?: string; tone?: "dark" | "light"; className?: string; id?: string;
}) {
  const rendered = await Promise.all(tabs.map(async (t) => ({ label: t.label, code: t.code.trim(), html: await highlight(t.code, t.lang, tone) })));
  return <CodeTabs tabs={rendered} title={title} tone={tone} className={className} id={id} />;
}
