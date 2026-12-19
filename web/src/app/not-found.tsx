import type { Metadata } from "next";
import Link from "next/link";
import { Nav } from "@/components/site/Nav";
import { Footer } from "@/components/site/Footer";
import { Button } from "@/components/ui/Button";
import { brand } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Page not found",
  description: `This page doesn't exist on ${brand.name}. Try the homepage, product, pricing, docs or guides.`,
  robots: { index: false, follow: true },
};

const links = [
  { href: "/product", title: "Product", desc: "Rewrite and Detect, in the web app" },
  { href: "/pricing", title: "Pricing", desc: "Pay for words, not seats" },
  { href: "/developers", title: "Developers", desc: "The Rewrite and Detect APIs" },
  { href: "/docs", title: "Docs", desc: "Quickstart, concepts and API reference" },
  { href: "/guides", title: "Guides", desc: "Sourced guides on AI writing and detectors" },
];

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col">
      <Nav />
      <main className="flex-1">
        <div className="container-x pt-16 pb-24 text-center sm:pt-24 sm:pb-32">
          <p className="font-mono text-[13px] tracking-wide text-caption">404</p>
          <h1 className="h-display mx-auto mt-4 max-w-[760px] text-balance">This page isn&apos;t here.</h1>
          <p className="lede mx-auto mt-5 max-w-[560px] text-balance">
            The link may be old, or the address has a typo. One of these should get you where you meant to go.
          </p>

          <ul className="mx-auto mt-12 grid max-w-[1000px] gap-3 text-left sm:grid-cols-2 lg:grid-cols-5">
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href}
                  className="group flex h-full flex-col rounded-[24px] border border-line bg-white p-5 transition-colors duration-300 hover:border-line-strong">
                  <span className="text-[17px] font-semibold text-ink">{l.title} <span className="text-accent" aria-hidden>›</span></span>
                  <span className="mt-1 text-[13px] leading-snug text-muted">{l.desc}</span>
                </Link>
              </li>
            ))}
          </ul>

          <p className="mt-10 text-[15px] text-muted">
            Still stuck? Email <a href={`mailto:${brand.supportEmail}`} className="text-accent hover:underline">{brand.supportEmail}</a> and tell us which link sent you here.
          </p>
          <div className="mt-8 flex justify-center"><Button href="/" size="lg">Back to the homepage</Button></div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
