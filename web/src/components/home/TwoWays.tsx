import Link from "next/link";
import { Reveal } from "@/components/ui/Reveal";
import { WEB_APP_ON_SALE } from "@/lib/plans";
import { apiFrom, appFrom } from "./home";

/** Web app or API: two products, one rewrite engine. */
export function TwoWays() {
  const ways = [
    ...(WEB_APP_ON_SALE ? [{ kicker: "Web app", title: "For people who write.", body: `Paste, rewrite, copy. From ${appFrom} a month.`, href: "/#try", cta: "Try it free ›" }] : []),
    { kicker: "API", title: "For teams that publish at volume.", body: `One call from your CMS or pipeline. From ${apiFrom} a month.`, href: "/developers", cta: "Explore the API ›" },
  ];
  return (
    <section className="bg-bg-subtle py-24 sm:py-32" id="developers">
      <div className="container-x">
        <h2 className="sr-only">Two ways to use it</h2>
        <div className="grid gap-4 md:grid-cols-2 md:gap-5">
          {ways.map((w, i) => (
            <Reveal key={w.kicker} delay={i * 0.08} className="flex flex-col gap-3.5 rounded-[24px] bg-white p-8 sm:p-11">
              <span className="text-[13px] font-semibold tracking-[0.06em] text-caption uppercase">{w.kicker}</span>
              <h3 className="font-display text-[28px] leading-[1.1] font-extrabold tracking-[-0.03em] text-ink sm:text-[34px]">{w.title}</h3>
              <p className="text-[17px] leading-[1.55] text-muted">{w.body}</p>
              <Link href={w.href} className="link-more mt-1 w-fit text-[17px]">{w.cta}</Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
