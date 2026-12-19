import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { brand } from "@/lib/brand";
import { CONSENT_COOKIE } from "@/lib/consent";
import { dataPolicy } from "@/lib/policy";
import { CookieSettingsButton } from "@/components/consent/CookieSettingsButton";
import { LegalNote, LegalTable, type Clause } from "./LegalDoc";

/**
 * Cookie Policy. The necessary entries match what the site actually stores: the consent cookie (lib/consent),
 * the Supabase sign-in session (lib/supabase), the sign-in hand-off across the provider redirect (lib/auth-flow) and the dashboard's test/live preference. Third-party lifetimes are
 * as each provider publishes them. Customer-facing text names partners by category only (owner, Oct 2026); the cookie
 * names themselves are technical facts and stay.
 */
const B = brand.name;
const mail = <a href={`mailto:${brand.supportEmail}`}>{brand.supportEmail}</a>;
const name = (n: string) => <code>{n}</code>;

const necessary: React.ReactNode[][] = [
  [name(CONSENT_COOKIE), "Cookie", B, "Remembers your cookie choice so we don't ask on every page.", "6 months"],
  [name("sb-…-auth-token"), "Local storage", `${B} (sign-in)`, "Keeps you signed in to the dashboard. Set only when you sign in. While you sign in, a one-time check value is kept next to it and removed once sign-in completes.", "Until you sign out"],
  [name("iv_auth_pending"), "Session storage", `${B} (sign-in)`, "Remembers, while you sign in with Google or Microsoft, which option you picked, when you agreed to the terms and whether you ticked the tips-and-product-emails box. No email or name.", "Removed when sign-in completes, or when you close the tab"],
  [name("dash.env"), "Session storage", B, "Remembers whether the dashboard shows test or live data.", "Until you close the tab"],
];

const optional: React.ReactNode[][] = [
  [name("_ga"), "Analytics partner", "Analytics", "Analytics cookie. Tells visits from different browsers apart, to count visitors.", "About 2 years"],
  [name("_ga_*"), "Analytics partner", "Analytics", "Analytics cookie. Keeps the state of the current visit.", "About 2 years"],
  [name("_gcl_au"), "Advertising partner (search)", "Advertising", "Links a sign-up on our site to the search ad that led to it.", "About 90 days"],
  [name("_fbp"), "Advertising partner (social)", "Advertising", "Identifies your browser to measure ads on that partner's social networks.", "About 90 days"],
  [name("_fbc"), "Advertising partner (social)", "Advertising", "Stores the click ID when you arrive from that partner's ad.", "About 90 days"],
  [name("_ttp"), "Advertising partner (video)", "Advertising", "Identifies your browser to measure ads on that partner's video platform.", "About 13 months"],
  [name("ttclid"), "Advertising partner (video)", "Advertising", "Stores the click ID when you arrive from that partner's ad.", "About 13 months"],
  [name("iv_pending_conversion"), B, "Analytics or advertising", "Local storage. Holds a sign-up or purchase event from the dashboard until you next open a marketing page, so it can be counted. Only if you allowed analytics or advertising.", "Up to 7 days"],
];

export const cookies: Clause[] = [
  {
    id: "what", title: "What cookies are",
    body: (
      <p>
        Cookies are small files a website stores in your browser. Similar tools, such as pixels, local storage and session storage, work the
        same way, and this policy covers them too. Some are needed for the site to work. Others are optional, and we only set them if you agree.
      </p>
    ),
  },
  {
    id: "categories", title: "The three categories",
    body: (
      <>
        <ul>
          <li><strong>Strictly necessary.</strong> Sign-in and remembering your cookie choice. Always on, because the site can&apos;t work without them. They are never used for advertising.</li>
          <li><strong>Analytics.</strong> Count visits and show which marketing pages are useful. Off until you allow them.</li>
          <li><strong>Advertising.</strong> Measure which ads on search, social and video advertising platforms lead to visits and sign-ups. Off until you allow them.</li>
        </ul>
        <LegalNote>
          Analytics and advertising tags load only on our marketing pages, which include the sign-in and sign-up pages. They never load in the
          dashboard, the documentation or the page that completes sign-in, and they never see the text you send us, your rewrites or your scores.
        </LegalNote>
      </>
    ),
  },
  {
    id: "necessary", title: "Strictly necessary cookies and storage",
    body: <LegalTable head={["Name", "Type", "Set by", "Purpose", "Lifetime"]} rows={necessary} />,
  },
  {
    id: "optional", title: "Analytics and advertising cookies",
    body: (
      <>
        <p>These are set only on marketing pages and only after you allow the category. Lifetimes are as each provider publishes them, are approximate, and may change.</p>
        <LegalTable head={["Name", "Provider", "Category", "Purpose", "Lifetime"]} rows={optional} />
        <p>
          Each partner uses this data under its own privacy policy. Email {mail} and we&apos;ll tell you who sets each cookie and send links to
          their policies.
        </p>
      </>
    ),
  },
  {
    id: "choices", title: "Changing your choice",
    body: (
      <>
        <p>
          When you first visit a marketing page, a banner asks whether to allow analytics and advertising cookies. Refusing is as easy as
          accepting, and the site works the same either way. You can change your choice at any time with &ldquo;Cookie settings&rdquo; in the
          site footer, or here:
        </p>
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-bg-subtle p-4 hairline">
          <CookieSettingsButton className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-ink px-4 text-[14px] font-medium text-white shadow-[0_8px_24px_-10px_rgba(0,0,0,.45)] transition-colors hover:bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
            <SlidersHorizontal className="size-4" strokeWidth={1.75} aria-hidden />
            Open cookie settings
          </CookieSettingsButton>
          <span className="text-[13.5px] text-muted">Your choice is stored in {name(CONSENT_COOKIE)} for 6 months, then we ask again.</span>
        </div>
        <p>
          If your browser sends a Global Privacy Control signal, we treat it as a refusal of advertising cookies. You can also block or delete
          cookies and site data in your browser settings; blocking site storage will stop sign-in from working.
        </p>
        <p>&ldquo;Marketing pages&rdquo; means the home page and pages under {dataPolicy.pixelPaths.filter((p) => p !== "/").map((p, i, a) => <span key={p}>{name(p)}{i < a.length - 2 ? ", " : i === a.length - 2 ? " and " : ""}</span>)}.</p>
      </>
    ),
  },
  {
    id: "more", title: "More information",
    body: <p>The <Link href="/legal/privacy#advertising">Privacy Policy</Link> explains what advertising partners receive and your rights. Questions: {mail}.</p>,
  },
];
