import Link from "next/link";
import { APP_TRIAL } from "contract";
import { brand } from "@/lib/brand";
import { DETECT_RATIO, overage, usd } from "@/lib/plans";
import { dataPolicy } from "@/lib/policy";
import { LegalTable, LegalNote, type Clause } from "./LegalDoc";

/**
 * Terms of Service. Facts come from lib/brand (entity, governing law), lib/plans (prices, overage) and
 * lib/policy (retention, refunds), which describe what the backend actually does. Keep them in step.
 */
const B = brand.name;
const entity = brand.legal.entity;
const mail = <a href={`mailto:${brand.supportEmail}`}>{brand.supportEmail}</a>;
const perWord = Math.round(1 / DETECT_RATIO);

export const terms: Clause[] = [
  {
    id: "agreement", title: "Agreement",
    body: (
      <>
        <p>
          These Terms of Service (&ldquo;Terms&rdquo;) are a contract between you and {entity} (&ldquo;{B}&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;).
          They cover the {B} websites, the API, the dashboard, documentation and related services (the &ldquo;Services&rdquo;).
        </p>
        <p>
          &ldquo;You&rdquo; means the person or organisation that holds the account. If you accept these Terms for an organisation, you confirm
          you have authority to bind it. The <Link href="/legal/acceptable-use">Acceptable Use Policy</Link>,
          the <Link href="/legal/refunds">Payments and refunds</Link> policy and any order you place form part of these Terms.
          The <Link href="/legal/privacy">Privacy Policy</Link> explains how we handle personal data.
        </p>
        <p>By creating an account, paying for a plan or using the Services, you agree to these Terms. If you don&apos;t agree, don&apos;t use the Services.</p>
      </>
    ),
  },
  {
    id: "eligibility", title: "Who can use the Services",
    body: (
      <>
        <p>You must be 18 or over and use the Services for business, professional or publishing purposes. The Services are not available to:</p>
        <ol type="a">
          <li>students, for coursework, exams, applications or any other assessed or submitted academic work;</li>
          <li>schools, colleges, universities and other educational institutions, for teaching, assessment or admissions;</li>
          <li>governments, government agencies and anyone acting for them, unless we have agreed otherwise in a signed contract; and</li>
          <li>anyone barred by sanctions or export laws, or previously suspended by us.</li>
        </ol>
        <p>The <Link href="/legal/acceptable-use#eligibility">Acceptable Use Policy</Link> sets out these exclusions in full.</p>
      </>
    ),
  },
  {
    id: "accounts", title: "Your account",
    body: (
      <ul>
        <li>Give us accurate details and keep them up to date, including the email address we send billing notices to.</li>
        <li>Keep the email or Google or Microsoft account you sign in with secure, and keep your API keys secret. You are responsible for everything done through your account and keys.</li>
        <li>Tell us straight away at {mail} if you think someone has used your account or a key without permission.</li>
        <li>One account per person or organisation. Don&apos;t create extra accounts to get around limits.</li>
      </ul>
    ),
  },
  {
    id: "subscriptions", title: "Subscriptions and renewal",
    body: (
      <>
        <p>Plans are sold as subscriptions, billed monthly or annually in advance. The plan, price and billing period are shown before you pay.</p>
        <ol type="a">
          <li><strong>Automatic renewal.</strong> Your subscription renews automatically at the end of each billing period, for the same period,
            and we charge your payment method at the then-current price until you cancel.</li>
          <li><strong>Cancel anytime online.</strong> You can cancel in Billing in your dashboard at any time, without contacting us.
            Cancelling stops future renewals. You keep access until the end of the period you have paid for, and we won&apos;t charge you again.</li>
          <li><strong>Plan changes.</strong> You can change plans in Billing. The amount due for a change is shown before you confirm it.</li>
          <li><strong>Word allowances.</strong> Each plan includes a monthly word allowance that resets every month, on monthly and annual
            plans alike. Unused words don&apos;t carry over. Rewrite uses one word of allowance per word; Detect uses one word for
            every {perWord} words scanned. Requests that fail a strict fact check use no words.</li>
        </ol>
      </>
    ),
  },
  {
    id: "free-try", title: "Free try",
    body: (
      <>
        <p>
          A new web app account that signs in with Google or Microsoft gets one free rewrite of up to {APP_TRIAL.words} words, with no payment
          details needed. It is a try, not a plan: it includes no API access and no voice profiles.
        </p>
        <ol type="a">
          <li><strong>One per person.</strong> The free try is offered once per person and once per email address, ever, including on accounts that
            were later deleted. To enforce this we keep a keyed hash of the address, as the <Link href="/legal/privacy#retention">Privacy Policy</Link> describes.</li>
          <li><strong>Not available</strong> to accounts that only sign in with an email link, through API keys, or to anyone who has or had a paid plan.</li>
          <li><strong>Ends</strong> when the free rewrite is used or when the account buys any plan, whichever comes first. A rewrite that fails a
            strict fact check isn&apos;t charged and leaves the try unused.</li>
          <li><strong>Changes.</strong> We may change, limit or withdraw the free try at any time, and we may refuse or cancel it where we suspect
            abuse, such as extra accounts created to get another one.</li>
          <li>Nothing is paid for the free try, so the <a href="#payments-final">payments clause</a> and the <Link href="/legal/refunds">Payments and refunds</Link> policy
            don&apos;t apply to it. These Terms otherwise apply in full.</li>
        </ol>
      </>
    ),
  },
  {
    id: "prices", title: "Prices and taxes",
    body: (
      <>
        <p>
          Prices are listed on the <Link href="/pricing">pricing page</Link> in US dollars. They don&apos;t include sales tax, VAT, GST or similar
          taxes, which we add where the law requires and show before you pay. Our payment processor handles payments; we never see full card numbers.
        </p>
        <p>
          We may change prices. A change applies from your next renewal, and we will email you at least 30 days before it takes effect,
          so you can cancel first if you don&apos;t want to continue.
        </p>
      </>
    ),
  },
  {
    id: "overage", title: "Pay-as-you-go overage",
    body: (
      <>
        <p>
          If you use up your monthly allowance, requests stop until it resets (the API returns <code>402</code>) unless you have turned on
          overage. Overage is optional and off by default. You can turn it on, off, or change its limit in Billing at any time.
        </p>
        <ol type="a">
          <li><strong>Spend cap.</strong> When you turn overage on, you set a monthly spend cap. We never charge more than the cap in a month.
            When it is reached, requests stop until your allowance resets.</li>
          <li><strong>Rate.</strong> Overage is charged per 1,000 words, rounded up per request, at the rate below.</li>
          <li><strong>Billing.</strong> Overage is billed monthly in arrears, to the payment method on file, on monthly and annual plans alike.</li>
          <li>Enterprise overage is set by contract.</li>
        </ol>
        <LegalTable head={["Plans", "Overage rate", "Default cap", "Cap options"]} rows={[
          ["API plans (Basic, Pro and Ultra API)", `${usd(overage.api.per1k)} per 1,000 words`, usd(overage.api.defaultCap, false), overage.api.capOptions.map((c) => usd(c, false)).join(", ")],
        ]} />
      </>
    ),
  },
  {
    id: "payments-final", title: "All payments are final",
    body: (
      <>
        <p>
          {dataPolicy.refunds} This includes subscription fees, unused words, partial billing periods, downgrades and overage already used.
          Cancelling stops future renewals; it doesn&apos;t refund the current period. The <Link href="/legal/refunds">Payments and refunds</Link> policy
          has the details.
        </p>
        <LegalNote>
          <strong>EU and UK consumers.</strong> Access starts as soon as you pay. At checkout you ask us to start the service immediately and
          acknowledge that you lose your 14-day right of withdrawal once it starts. Without that request and acknowledgement, we don&apos;t
          start the service.
        </LegalNote>
        <p>We correct genuine billing mistakes, such as a duplicate charge. That is a correction, not a refund.</p>
      </>
    ),
  },
  {
    id: "failed-payments", title: "Failed payments and chargebacks",
    body: (
      <ul>
        <li>If a payment fails, our payment processor may retry it. Update your payment method in Billing to avoid interruption.</li>
        <li>If the payment still fails, we may pause your access, including API keys, until the amount is paid.</li>
        <li>If you think a charge is wrong, contact {mail} before disputing it with your bank.</li>
        <li>If you file a chargeback for a valid charge, we may suspend the account while it is open and close it if the dispute is decided in our favour.
          You remain responsible for amounts owed and reasonable costs of collecting them.</li>
      </ul>
    ),
  },
  {
    id: "api", title: "API terms",
    body: (
      <ol type="a">
        <li><strong>Keys.</strong> API keys are secret credentials. Store them in a server-side secret store, never in client code. We store keys
          hashed, so we can&apos;t show one again; revoke a key and create a new one if it may have leaked.</li>
        <li><strong>Test keys.</strong> Test keys return sample results without running the live models and use no words. Their output isn&apos;t a rewrite of your text.</li>
        <li><strong>Rate limits.</strong> Each API plan has a requests-per-minute limit and other limits listed in the{" "}
          <Link href="/docs/rate-limits">documentation</Link>. Requests over a limit return <code>429</code>. Don&apos;t work around limits.</li>
        <li><strong>Async results.</strong> {dataPolicy.api} Collect results promptly; once deleted, we can&apos;t recover them.</li>
        <li><strong>Changes.</strong> We give at least 30 days&apos; notice in the <Link href="/docs/changelog">changelog</Link> before a breaking change to a stable endpoint.</li>
        <li><strong>Your applications.</strong> If you build on the API, you are responsible for your application and its users, including their compliance with these Terms and the Acceptable Use Policy.</li>
      </ol>
    ),
  },
  {
    id: "availability", title: "Availability",
    body: (
      <>
        <p>
          The Services depend on database, payment, email and inference providers. If inference capacity is unavailable, accepted jobs wait in
          the queue and run when it returns, for up to 120 minutes after they were created. A job that can&apos;t run in that time fails
          with <code>capacity_unavailable</code>, and nothing is billed for it. We don&apos;t offer an uptime or latency commitment, or service credits, at this time.
        </p>
        <p>We may change, add or remove features. We will give notice in the changelog or by email before removing a feature you pay for.</p>
      </>
    ),
  },
  {
    id: "content", title: "Your content",
    body: (
      <>
        <p>
          &ldquo;Input&rdquo; is the text and samples you send us. &ldquo;Output&rdquo; is what the Services return. As between you and us,
          <strong> you own your Input and your Output</strong>. We assign to you any rights we may have in Output.
        </p>
        <p>
          You give us a limited, non-exclusive licence to process Input and Output, through us and the service providers listed in the{" "}
          <Link href="/legal/privacy#processors">Privacy Policy</Link>, only to provide, secure and support the Services for you. {dataPolicy.api}{" "}
          {dataPolicy.voiceProfiles} <Link href="/legal/data">What happens to your text</Link> explains each step.
        </p>
        <p>{dataPolicy.modelProvider}</p>
        <p>{dataPolicy.training} {dataPolicy.selling}</p>
        <p>
          You confirm you have the rights you need in your Input, and that sending it to us doesn&apos;t break any law or any duty you owe someone
          else. Don&apos;t send passwords, payment card details or other content you aren&apos;t allowed to share.
        </p>
      </>
    ),
  },
  {
    id: "scores", title: "Scores and Output: no guarantees",
    body: (
      <ul>
        <li>Detection scores are statistical signals, not proof that anyone did or didn&apos;t write a text. Don&apos;t use them on their own to make decisions about people, such as employment, housing or credit decisions.</li>
        <li>We don&apos;t promise how any third-party detector, platform, search engine or reviewer will classify any text, now or later. Their systems change without notice.</li>
        <li>A voice profile approximates measured writing habits. It doesn&apos;t make Output the work of the person profiled.</li>
        <li>Fact checks compare Output with your Input. They don&apos;t check that your Input is true, and AI can still change meaning in ways a check doesn&apos;t catch.</li>
        <li>Output may resemble output produced for others and isn&apos;t guaranteed to be unique or protected by copyright.</li>
        <li>Review every Output before you use it. You are responsible for what you publish and for any disclosure the law or a platform requires.</li>
      </ul>
    ),
  },
  {
    id: "no-scraping", title: "Protecting the Software: no scraping, no reverse engineering, no model training",
    body: (
      <>
        <p>This section separates two things:</p>
        <ul>
          <li><strong>&ldquo;Public Content&rdquo;</strong> means our publicly accessible marketing pages, guides, research, documentation, status and legal pages.</li>
          <li><strong>&ldquo;the Software&rdquo;</strong> means the web app, dashboard, account area and API, the rewrite and
            detection systems, and their Output, scores, voice profiles, models, prompts, methods and code.</li>
        </ul>
        <LegalNote>
          <strong>Public Content is open to search engines and AI systems.</strong> They may crawl, index, cache, summarize, quote, cite and learn
          from Public Content in line with our robots.txt, as long as they don&apos;t misrepresent it and attribute it where they quote it. Even so,
          no one may mass-copy Public Content to republish or mirror the site or to build a competing product.
        </LegalNote>
        <LegalNote tone="warn">
          <strong>The Software is not.</strong> Use it through the dashboard and the documented API with your own key. Don&apos;t
          point bots or AI agents at it, don&apos;t copy it in bulk, don&apos;t use it to train or build another model or tool, and don&apos;t
          try to work out how it works from the outside. Breaking these rules can end your account at once, without a refund.
        </LegalNote>
        <p>For the Software, you must not, and must not allow or help anyone else to, do any of the following without our prior written consent:</p>
        <ol type="a">
          <li><strong>Automated access.</strong> Access or use the Software with bots, crawlers, scrapers, spiders, headless browsers, AI agents,
            data-mining or extraction tools, or other automated means. The one exception is the documented API, used with a valid key within your
            plan&apos;s limits. If you send an AI agent or browser automation to use the Software for you, you are responsible for everything it
            does, and these Terms apply to it as if you had acted yourself.</li>
          <li><strong>Bulk collection.</strong> Systematically retrieve, copy or download Output, detection scores, voice profiles or other data
            from the Software to build or add to any database, dataset, corpus, index or other collection.</li>
          <li><strong>AI training and distillation.</strong> Use the Software, its Output or detection scores to train, fine-tune, distill,
            evaluate in order to replicate, or otherwise develop any AI model, detector, humanizer, rewriting tool, or competing product or
            service. This applies to you, your contractors and anyone acting for you.</li>
          <li><strong>Reverse engineering.</strong> Decompile, disassemble, decode or deobfuscate the Software, or try to derive its source code,
            model weights, prompts, system instructions, scoring methods, voice-modelling methods, thresholds or training data. This includes
            systematic or adversarial querying, such as varying inputs to map how scores or rewrites respond, designed to infer, replicate or
            approximate how the Software works, and prompt-injection or jailbreak attempts to extract internal instructions or configuration.</li>
          <li><strong>Exploitation and circumvention.</strong> Get around rate limits, word allowances, metering, authentication, paywalls or any
            other technical protection; use several accounts, or share accounts or keys, to avoid limits; probe, scan, load-test or test the
            security of the Software; or interfere with or disrupt it. Security researchers who want to test the Software should ask first at {mail}.</li>
          <li><strong>Reselling and mirroring.</strong> Resell, mirror, frame or white-label the Software, or offer it or its Output as a service
            to third parties, without a written agreement with us.</li>
        </ol>
        <p>
          <strong>Text and data mining.</strong> We reserve all rights to text and data mining of the Software, including under Article 4 of EU
          Directive 2019/790. Public Content is excluded from this reservation.
        </p>
        <h3>Enforcement</h3>
        <ul>
          <li>We may monitor for, detect and block any of the activity above, and rate-limit, suspend or terminate the accounts and keys involved
            immediately, without notice. No refund is due; all payments are final in any case.</li>
          <li>You agree that a breach of this section causes us irreparable harm, and that we may seek an injunction or other court order to stop
            it, without posting a bond where the law allows, in addition to any other remedy.</li>
          <li>If you breach this section, you will pay our reasonable costs of investigating and enforcing it, including legal fees.</li>
          <li>We reserve all our rights under computer-misuse, anti-circumvention and intellectual-property laws.</li>
        </ul>
        <p>This section survives the end of your subscription, your account and these Terms.</p>
      </>
    ),
  },
  {
    id: "acceptable-use", title: "Acceptable use",
    body: <p>The <Link href="/legal/acceptable-use">Acceptable Use Policy</Link> is part of these Terms. If you or your users break it, we may act as it describes, including suspending the account without a refund.</p>,
  },
  {
    id: "our-ip", title: "Our property",
    body: (
      <>
        <p>
          The Services, including software, models, prompts, documentation, designs and the {B} name and logo, belong to us or our licensors.
          These Terms give you a right to use the Services while your subscription is active. They don&apos;t transfer ownership of anything of ours.
        </p>
        <p>If you send us feedback or ideas, we may use them without owing you anything.</p>
      </>
    ),
  },
  {
    id: "third-parties", title: "Third-party services",
    body: <p>Payments are processed by our payment processor, and its own terms apply to your payment. Our other service providers are listed in the <Link href="/legal/privacy#processors">Privacy Policy</Link>. We aren&apos;t responsible for third-party services you connect to the API, such as your CMS or automation tools.</p>,
  },
  {
    id: "termination", title: "Suspension and termination",
    body: (
      <ol type="a">
        <li><strong>By you.</strong> You can cancel your subscription in Billing at any time. To close your account, email {mail} from the
          address on the account. We confirm it&apos;s you, then delete the account within 30 days.</li>
        <li><strong>By us.</strong> We may suspend or end your access, with notice where practical, if you breach these Terms or the Acceptable Use Policy,
          if payment is overdue, if the law requires it, or if your use puts the Services or other customers at risk.</li>
        <li><strong>Effect.</strong> When an account ends, access stops, API keys are revoked and unused words lapse. No refund is due, except where the law requires it.
          We delete account data as described in the <Link href="/legal/privacy#retention">Privacy Policy</Link>.</li>
        <li>Sections that by their nature should survive, such as payment obligations, ownership, <a href="#no-scraping">protecting the Software</a>, disclaimers, limits of liability and indemnity, survive termination.</li>
      </ol>
    ),
  },
  {
    id: "disclaimers", title: "Disclaimers",
    body: (
      <p>
        Except as these Terms expressly say, the Services and all Output are provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;. To the extent the
        law allows, we disclaim all other warranties, express or implied, including merchantability, fitness for a particular purpose,
        accuracy and non-infringement. We don&apos;t promise the Services will be uninterrupted or error-free.
      </p>
    ),
  },
  {
    id: "liability", title: "Limitation of liability",
    body: (
      <>
        <p>To the extent the law allows:</p>
        <ol type="a">
          <li>neither party is liable for indirect, incidental, special, consequential or punitive damages, or for lost profits, revenue, data or goodwill; and</li>
          <li>each party&apos;s total liability arising out of or relating to these Terms is limited to the amounts you paid us in the 12 months before the event that gave rise to the claim.</li>
        </ol>
        <p>These limits don&apos;t apply to your payment obligations, your indemnity, or liability that can&apos;t be limited by law, such as for fraud or for death or personal injury caused by negligence.</p>
      </>
    ),
  },
  {
    id: "indemnity", title: "Indemnity",
    body: (
      <p>
        You will defend and indemnify {B}, its affiliates and their officers and employees against claims, losses and costs (including reasonable
        legal fees) arising from your Input, your use of Output, your breach of these Terms or the Acceptable Use Policy, or your breach of law.
      </p>
    ),
  },
  {
    id: "changes", title: "Changes to these Terms",
    body: (
      <p>
        We may update these Terms. For material changes we email account holders at least 30 days before they take effect. The &ldquo;Last
        updated&rdquo; date shows the current version. If you keep using the Services after a change takes effect, the new Terms apply. If you
        don&apos;t agree, cancel before then.
      </p>
    ),
  },
  {
    id: "law", title: "Governing law and disputes",
    body: (
      <>
        <p>
          These Terms are governed by the laws of {brand.legal.governingLaw}, without regard to conflict-of-law rules. The state and federal
          courts located in Nevada have exclusive jurisdiction, and both parties agree to it.
        </p>
        <p>
          If you are a consumer, you keep the protection of the mandatory laws of the country where you live, and you may bring proceedings in
          its courts. Before starting any claim, contact us at {mail} so we can try to resolve it informally.
        </p>
      </>
    ),
  },
  {
    id: "general", title: "General",
    body: (
      <ul>
        <li>These Terms and the documents they refer to are the whole agreement between us about the Services.</li>
        <li>If a court finds part of these Terms unenforceable, the rest stays in effect.</li>
        <li>Not enforcing a right straight away doesn&apos;t mean we give it up.</li>
        <li>You may not transfer these Terms without our written consent. We may transfer them to a successor business.</li>
        <li>Neither party is liable for delays caused by events outside its reasonable control.</li>
        <li>We send notices to your account email. You send notices to {mail}.</li>
      </ul>
    ),
  },
  {
    id: "contact", title: "Contact",
    body: <p>Questions about these Terms: {mail}. The contracting party is {entity}.</p>,
  },
];
