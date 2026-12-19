import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { CookieSettingsButton } from "@/components/consent/CookieSettingsButton";
import { brand } from "@/lib/brand";
import { footerColumns } from "@/lib/nav";

const small = "text-[13px] text-caption transition-colors hover:text-ink";
/** "the State of Nevada, USA" → "Nevada, USA": the short place form of the governing law in lib/brand. */
const jurisdiction = brand.legal.governingLaw.replace(/^the\s+/i, "").replace(/^state of\s+/i, "");

export function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="container-x grid grid-cols-2 gap-x-6 gap-y-10 py-14 sm:grid-cols-3 lg:grid-cols-[1.4fr_repeat(4,1fr)] lg:gap-x-8">
        <div className="col-span-2 sm:col-span-3 lg:col-span-1">
          <Logo />
          <a href={`mailto:${brand.supportEmail}`} className="mt-4 block text-[14px] text-muted hover:text-ink">{brand.supportEmail}</a>
        </div>
        {footerColumns.map((c) => (
          <nav key={c.h} aria-label={c.h}>
            <p className="text-[13px] font-semibold text-ink">{c.h}</p>
            <ul className="mt-4 space-y-2.5">
              {c.l.map(([t, h]) => (
                <li key={t}><Link href={h} className="text-[14px] text-muted transition-colors hover:text-ink">{t}</Link></li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="container-x flex flex-col gap-3 border-t border-line py-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[13px] text-caption">
          © {new Date().getFullYear()} {brand.legal.entity} · {jurisdiction}{brand.legal.mailingAddress ? ` · ${brand.legal.mailingAddress}` : ""}. AI-detector scores are signals, not proof of authorship. Automated access outside the documented API is prohibited (<Link href="/legal/terms#no-scraping" className="underline underline-offset-2 hover:text-ink">Terms</Link>).
        </p>
        <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2">
          <CookieSettingsButton className={`${small} cursor-pointer`} />
          <Link href="/legal/privacy#your-choices" className={small}>Your privacy choices</Link>
        </div>
      </div>
    </footer>
  );
}
