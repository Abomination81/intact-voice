import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { ConsentSpacer } from "@/components/auth/ConsentSpacer";
import { brand } from "@/lib/brand";

/**
 * Split-screen sign-in layout: a flat Ink Navy panel with the logo and the value line on the left, a calm white
 * column on the right. Below lg the panel collapses into a short header band.
 * Shared by /login, /signup and the /auth/callback consent step.
 */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-white text-ink lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <AuthPanel />
      <div className="relative flex min-w-0 flex-col px-4 pb-5 pt-8 sm:px-10 lg:min-h-dvh lg:px-[clamp(40px,5vw,88px)] lg:pt-12">
        <main id="main" className="mx-auto my-auto w-full max-w-[400px] py-6 lg:py-10">
          {children}
        </main>
        <footer className="mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[12.5px] text-muted">
          <nav aria-label="Legal" className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>© 2026 {brand.name}</span>
            <Link href="/legal/privacy" className="rounded transition-colors hover:text-ink">Privacy</Link>
            <Link href="/legal/terms" className="rounded transition-colors hover:text-ink">Terms</Link>
            <Link href="/legal/acceptable-use" className="rounded transition-colors hover:text-ink">Acceptable Use</Link>
          </nav>
          <a href={`mailto:${brand.supportEmail}`} className="rounded font-medium text-accent transition-colors hover:text-accent-ink">Contact support</a>
        </footer>
        <ConsentSpacer />
      </div>
    </div>
  );
}

function AuthPanel() {
  return (
    <aside
      aria-label={`${brand.name}: less like AI, more like you`}
      className="relative h-[176px] bg-night text-white sm:h-[208px] lg:sticky lg:top-0 lg:h-dvh lg:min-h-[620px]"
    >
      <div className="flex h-full flex-col justify-between px-4 py-5 sm:px-10 sm:py-7 lg:px-[clamp(40px,5vw,88px)] lg:py-12">
        <Logo dark className="w-fit" />
        <div>
          <p className="font-display text-[24px] font-extrabold leading-[1.08] tracking-[-0.035em] sm:text-[30px] lg:text-[clamp(36px,3.6vw,56px)]">
            Less like AI. More like you.
          </p>
          <p className="mt-4 hidden max-w-[440px] text-[17px] leading-relaxed text-night-muted lg:block">
            Drafts rewritten toward your own habits and phrases, with every fact checked against the source.
          </p>
        </div>
      </div>
    </aside>
  );
}
