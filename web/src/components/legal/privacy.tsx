import Link from "next/link";
import { brand } from "@/lib/brand";
import { dataPolicy } from "@/lib/policy";
import { LegalNote, LegalTable, type Clause } from "./LegalDoc";

/**
 * Privacy Policy. Every fact comes from lib/policy (`dataPolicy`), which mirrors what the engine and the
 * hosted services actually do. If the engine's retention changes, change lib/policy and this page together.
 * Service providers are named by category only, and the page never says where data is processed (owner, Oct 2026).
 */
const B = brand.name;
const entity = brand.legal.entity;
const mail = <a href={`mailto:${brand.supportEmail}`}>{brand.supportEmail}</a>;
const privacyMail = (
  <a href={`mailto:${brand.supportEmail}?subject=${encodeURIComponent("Privacy request")}`}>{brand.supportEmail}</a>
);
const ttl = dataPolicy.jobResultTtlMinutes;

/** Service providers by category: the shared list from lib/policy, plus support mail, which only carries what you email us. */
const processors = [
  ...dataPolicy.processors.map((p) => [p.name, p.purpose, p.content ? "Yes, to process a request" : "No"]),
  ["Email forwarding and mailbox providers", "Forward and hold support email sent to our support address", "Only what you put in an email"],
];

export const privacy: Clause[] = [
  {
    id: "who-we-are", title: "Who we are",
    body: (
      <>
        <p>
          This policy explains how {entity} (&ldquo;{B}&rdquo;, &ldquo;we&rdquo;) handles personal data when you visit our websites,
          use the API or the dashboard, or contact us. We are the controller of the personal data described here.
        </p>
        <p>Questions or requests: {privacyMail}.</p>
      </>
    ),
  },
  {
    id: "collect", title: "What we collect",
    body: (
      <>
        <p>We collect what we need to run your account, bill you and keep the service secure:</p>
        <LegalTable head={["Category", "What it includes", "Where it comes from"]} rows={[
          ["Account details", "Email address, workspace name, which sign-in method you use (Google, Microsoft or an email link) and sign-in records. If you sign in with Google or Microsoft, they send us your email address and, if your account shares them, your name and profile picture link. We never get or store a password.", "You, when you sign up, and Google or Microsoft if you sign in with them"],
          ["Billing records", "Plan, invoices and payment status. Card details are collected and held by our payment processor; we never see full card numbers.", "You, through our secure checkout"],
          ["Usage records", "Time, endpoint, status, word counts and timing for each request. Never the text.", "Your use of the API and dashboard"],
          ["API keys", "Stored hashed, with a name, last-used time, and a short visible prefix and the last four characters so you can recognise them. We show a full key once, when you create it.", "You"],
          ["Voice profiles", "Style measurements of the samples you upload and a few short example sentences from them. The samples themselves are deleted once the profile is built.", "You"],
          ["Support messages", "What you write to us and our replies", "You"],
          ["Email preferences", "Whether you agreed to tips and product emails, when and how (the signup box, or the notice shown where these emails are on by default), the country our hosting provider saw when you signed up (to apply the right consent rule), which of those emails we sent and when, and whether you unsubscribed.", "You, at signup and through unsubscribe links"],
          ["Free-try record", "To give each email address one free rewrite, a one-way keyed hash of your email address (lower-cased, with Gmail dots and +tags removed) and when the free try was granted. It can't be turned back into your address without a secret key.", "Derived from your account email"],
          ["Marketing site data", "Pages visited, the ad you came from, and browser or device identifiers. Only if you allow analytics or advertising cookies.", "Cookies and tags on our marketing pages"],
        ]} />
        <p>
          Our hosting and service providers also keep operational logs, such as IP addresses and request times, under their own retention.
          We don&apos;t ask for sensitive data such as health, beliefs or biometrics. Don&apos;t include it in text you send or in support messages.
        </p>
      </>
    ),
  },
  {
    id: "content", title: "Your content",
    body: (
      <>
        <p>The text you send to the API, the rewrites and scores we return, and the samples you use to build a voice are your content. We use it only to do what you asked.</p>
        <ul>
          <li><strong>Rewrites and detection.</strong> {dataPolicy.api}</li>
          <li><strong>Request logs.</strong> {dataPolicy.logs}</li>
          <li><strong>Retries.</strong> {dataPolicy.idempotency}</li>
          <li><strong>Voice profiles.</strong> {dataPolicy.voiceProfiles}</li>
        </ul>
        <p>
          <strong>Our AI language-model provider.</strong> {dataPolicy.modelProvider} <Link href="/legal/data">What happens to your text</Link> shows each step.
        </p>
        <p>{dataPolicy.training}</p>
      </>
    ),
  },
  {
    id: "use", title: "How we use it, and our legal bases",
    body: (
      <>
        <p>We use personal data to sign you in, run the requests you send, build the voice profiles you ask for, deliver jobs and webhooks, bill you, prevent misuse, fix problems and answer support. If you are in the EEA or UK, the GDPR requires a legal basis for each use. Ours are:</p>
        <LegalTable head={["Purpose", "Legal basis"]} rows={[
          ["Create and run your account, process requests, provide support", "Performance of our contract with you"],
          ["Bill you, collect payment, keep tax and accounting records", "Contract, and legal obligation"],
          ["Protect accounts, prevent fraud and abuse, enforce our policies", "Legitimate interests in a secure service"],
          ["Send service emails, such as sign-in links, email confirmations, receipts and security notices", "Contract, and legal obligation"],
          ["Send a few emails about your free try, tips and product news (you can unsubscribe in any of them). In the EEA, UK and Switzerland only if you tick the box at signup", "Consent in the EEA, UK and Switzerland; legitimate interests elsewhere, where the law allows"],
          ["Give each email address one free try, and prevent abuse of it", "Legitimate interests in preventing abuse"],
          ["Measure our marketing site and ad campaigns", "Consent, which you can withdraw at any time"],
        ]} />
        <p>We don&apos;t make decisions about you based solely on automated processing that have legal or similarly significant effects.</p>
      </>
    ),
  },
  {
    id: "processors", title: "Who processes it for us",
    body: (
      <>
        <p>These categories of service providers process data on our behalf to run the service. Only the ones marked below receive your content, and only to process a request: our authentication and database provider, our cloud hosting and computing providers, and our AI language-model provider.</p>
        <LegalTable head={["Service provider", "Purpose", "Receives your content"]} rows={processors} />
        <p>
          We may also disclose personal data if the law requires it, to protect people or the service from harm, or to a buyer as part of a
          merger or acquisition, under the same protections. {dataPolicy.selling}
        </p>
      </>
    ),
  },
  {
    id: "advertising", title: "Advertising and analytics on our marketing pages",
    body: (
      <>
        <p>
          We may advertise {B} on search, social and video advertising platforms, and use their tags, along with an analytics tool, to measure
          visits and which ads bring visitors and sign-ups. These tags load <strong>only on our marketing pages</strong>, <strong>only after you allow them</strong> in the cookie banner,
          and <strong>never</strong> in the dashboard, the documentation or the page that completes sign-in. The sign-in and sign-up pages count as marketing pages, so they may load these tags after you allow them.
        </p>
        <LegalTable head={["Partner", "Purpose"]} rows={dataPolicy.advertising.map((a) => [a.name, a.purpose])} />
        <p>
          If you allow them, these partners receive browsing data from our marketing pages: the pages you view, events such as starting a
          sign-up or completing a purchase (with the plan and amount, never your email or text), the ad you came from, and identifiers for your
          browser or device, including your IP address. They use it under their own privacy policies and may combine it with other data they hold about you.
        </p>
        <LegalNote>
          <strong>We never sell or share your content.</strong> Your text, rewrites, scores and samples never reach advertising partners.
          Browsing data from marketing pages goes to ad platforms only if you allow it. Under some US state laws, that counts as
          &ldquo;sharing&rdquo; for cross-context behavioral advertising, so you can opt out at any time (see <a href="#your-choices">Your privacy choices</a>).
        </LegalNote>
      </>
    ),
  },
  {
    id: "your-choices", title: "Your privacy choices",
    body: (
      <>
        <ul>
          <li><strong>Cookie settings.</strong> Use &ldquo;Cookie settings&rdquo; in the site footer, or the button on the <Link href="/legal/cookies#choices">Cookie Policy</Link>, to allow or refuse analytics and advertising cookies, and to change your mind later.</li>
          <li><strong>Opt out of sharing.</strong> Turning advertising off in Cookie settings stops advertising tags in your browser. You can also email {privacyMail} and we will apply the opt-out to your account.</li>
          <li><strong>Global Privacy Control.</strong> If your browser sends a Global Privacy Control (GPC) signal, we treat it as a request to opt out of sale and sharing, and don&apos;t load advertising tags.</li>
          <li><strong>In the dashboard.</strong> You can revoke API keys and delete voice profiles at any time.</li>
          <li><strong>Email.</strong> Service emails, such as sign-in links and email confirmations, are part of running your account. Our payment processor may send its own payment receipts. After you sign up we send a short series of emails about your free try (at most six, ending within about two weeks, and stopping when you choose a plan). Each has a one-click unsubscribe link.</li>
        </ul>
        <p>We don&apos;t sell personal data for money. We don&apos;t use or disclose sensitive personal information.</p>
      </>
    ),
  },
  {
    id: "cookies", title: "Cookies and browser storage",
    body: <p>We use a cookie to remember your cookie choice, browser storage to keep you signed in to the dashboard, and optional analytics and advertising cookies on marketing pages if you allow them. The <Link href="/legal/cookies">Cookie Policy</Link> lists each one.</p>,
  },
  {
    id: "retention", title: "How long we keep it",
    body: (
      <>
        <LegalTable head={["Data", "How long"]} rows={[
          ["Text you send (inputs)", "Deleted when processing finishes"],
          ["Results (rewrites and scores)", `Held, encrypted at rest by our database host, until your webhook receives them or you fetch them, then deleted. Deleted after ${ttl} minutes if not collected.`],
          ["Request logs", "Metadata only, never the text. Kept while your account is open."],
          ["Idempotency keys", "24 hours. The key, a hash of the request, the response status and the job ID (plus a text-free reply for voice creation). Never the text."],
          ["Writing samples for a voice", "Deleted once the profile is built"],
          ["Voice profiles", "Until you delete the voice or your account is deleted. Deleting a voice clears its measurements and example sentences."],
          ["Account details and API keys", "While your account is open. Deleted within 30 days after you ask us to close it."],
          ["Billing records", "Held by our payment processor for as long as tax and accounting law requires"],
          ["Request data kept by our AI language-model provider for abuse monitoring", "Up to 30 days, under its own terms"],
          ["A finished job's output kept by a computing provider we may use", "Up to 30 minutes"],
          ["Support messages", "As long as needed to resolve your request and keep a record of it. Deleted on request where the law allows."],
          ["Email preferences", "While your account is open; deleted with your account. An unsubscribe is kept for as long as the account exists."],
          ["Free-try record (hashed email)", "Kept after your account is deleted, so the same address can't claim another free try. It holds only the keyed hash and a date."],
          ["Your cookie choice", "6 months, then we ask again"],
        ]} />
        <p>
          Deleted data can remain in our database provider&apos;s backups until those backups expire. A copy of a result your own webhook
          received is in your systems, not ours.
        </p>
      </>
    ),
  },
  {
    id: "security", title: "Security",
    body: (
      <ul>
        <li>Traffic to the site and the API uses HTTPS. Connections to our database verify TLS certificates.</li>
        <li>API keys are stored hashed and shown once. There are no passwords: you sign in with Google, Microsoft or a one-time email link, through our authentication provider. Card details are handled by our payment processor, never by us.</li>
        <li>Access to production systems is limited to the people who run the service.</li>
        <li>These measures reduce risk; no service can promise absolute security. If a breach affects your personal data, we will tell you and the relevant regulators as the law requires.</li>
      </ul>
    ),
  },
  {
    id: "transfers", title: "International transfers",
    body: <p>{dataPolicy.transfers}</p>,
  },
  {
    id: "rights", title: "Your rights",
    body: (
      <>
        <h3>EEA, UK and Switzerland</h3>
        <p>
          You can ask to access, correct, delete or export your personal data, to restrict or object to how we use it, and to withdraw consent
          at any time. You can also complain to your local data protection authority.
        </p>
        <h3>United States</h3>
        <p>
          Depending on your state, including California, Colorado, Connecticut, Virginia and others with similar laws, you can ask to know and
          access the personal data we hold, correct it, delete it, receive a portable copy, and opt out of its sale, its sharing for
          cross-context behavioral advertising, and targeted advertising. We won&apos;t treat you differently for using these rights. You can
          use an authorised agent, and you can appeal our decision by replying to it.
        </p>
        <h3>How to make a request</h3>
        <p>
          Email {privacyMail} from the address on your account, with &ldquo;Privacy request&rdquo; in the subject. We confirm it&apos;s you before we
          disclose, change or delete anything, and we respond within the time the law where you live requires. Account deletion is completed
          within 30 days. Your text is deleted after each job, so a request covers your account details, usage records, voice profiles and
          support messages.
        </p>
      </>
    ),
  },
  {
    id: "children", title: "Children",
    body: <p>{B} is not for anyone under 18, and we don&apos;t knowingly collect personal data from them. If you believe someone under 18 has given us personal data, contact {mail} and we will delete it.</p>,
  },
  {
    id: "changes", title: "Changes to this policy",
    body: <p>We will update this page when our practices change and change the &ldquo;Last updated&rdquo; date. For material changes we email account holders before they take effect.</p>,
  },
  {
    id: "contact", title: "Contact",
    body: <p>Email {privacyMail}. The controller is {entity}.</p>,
  },
];
