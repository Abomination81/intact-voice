import type { Metadata } from "next";
import { Logo } from "@/components/brand/Logo";
import { UnsubscribeForm } from "@/components/email/UnsubscribeForm";
import { brand } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Unsubscribe",
  description: `Stop the ${brand.name} free-try and product emails.`,
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** Where the unsubscribe link in every follow-up email lands: one button, then done. No sign-in needed. */
export default async function UnsubscribePage({ searchParams }: PageProps<"/unsubscribe">) {
  const raw = (await searchParams).token;
  const token = (Array.isArray(raw) ? raw[0] : raw)?.slice(0, 200) ?? "";
  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <header className="container-x flex h-16 items-center">
        <Logo />
      </header>
      <main className="container-x flex flex-1 items-start justify-center pb-24 pt-12 sm:pt-24">
        <div className="w-full max-w-[480px] rounded-[24px] border border-line bg-white p-6 sm:p-8">
          <UnsubscribeForm token={token} />
        </div>
      </main>
    </div>
  );
}
