import Link from "next/link";
import { brand } from "@/lib/brand";
import { dataPolicy } from "@/lib/policy";
import { LegalNote, type Clause } from "./LegalDoc";

/** Payments and refunds: all payments final, with the statutory carve-out. The core sentence comes from lib/policy. */
const mail = (subject: string) => (
  <a href={`mailto:${brand.supportEmail}?subject=${encodeURIComponent(subject)}`}>{brand.supportEmail}</a>
);

export const refunds: Clause[] = [
  {
    id: "final", title: "All payments are final",
    body: (
      <>
        <p>{dataPolicy.refunds}</p>
        <p>
          Access starts the moment you pay, and the words in your plan are available straight away. That is why we don&apos;t offer refunds
          once a payment has gone through. Please pick your plan and billing period with care. The <Link href="/pricing">pricing page</Link> shows
          what each plan includes, and free test keys let you build against the API before you buy.
        </p>
      </>
    ),
  },
  {
    id: "covers", title: "What this covers",
    body: (
      <>
        <p>We don&apos;t refund or credit:</p>
        <ul>
          <li><strong>Unused words.</strong> Allowances reset each month and don&apos;t carry over.</li>
          <li><strong>Partial periods.</strong> Cancelling part-way through a month or a year doesn&apos;t refund the rest of it.</li>
          <li><strong>Annual plans.</strong> An annual payment covers 12 months and isn&apos;t refunded after it is made, in whole or in part.</li>
          <li><strong>Downgrades.</strong> Moving to a smaller plan doesn&apos;t refund any part of what you already paid.</li>
          <li><strong>Overage already used.</strong> Pay-as-you-go words you used are billed at the end of the month, up to the spend cap you set.</li>
          <li><strong>Suspended or closed accounts.</strong> Including accounts closed for breaking the <Link href="/legal/acceptable-use">Acceptable Use Policy</Link> or the <Link href="/legal/terms">Terms</Link>.</li>
        </ul>
      </>
    ),
  },
  {
    id: "cancel", title: "Cancelling",
    body: (
      <p>
        Your plan renews automatically. You can cancel at any time in Billing in your dashboard, without contacting us. Cancelling stops
        future renewals. You keep your plan until the end of the period you&apos;ve paid for, and you won&apos;t be charged again. To avoid an
        annual renewal, cancel before the renewal date shown in Billing.
      </p>
    ),
  },
  {
    id: "law", title: "Where the law gives you more",
    body: (
      <>
        <p>
          Nothing in this policy takes away rights you have under the law where you live. If a law requires a refund in a particular case,
          we will give it.
        </p>
        <LegalNote>
          <strong>EU and UK consumers: the 14-day right of withdrawal.</strong> Consumers in the EU and UK normally have 14 days to withdraw
          from an online purchase. For digital services that start straight away, that right ends once the service starts, if you asked us to
          start immediately and acknowledged you would lose it. We ask for both before checkout. If we failed to ask, the 14-day
          right still applies, and we will honour it.
        </LegalNote>
      </>
    ),
  },
  {
    id: "errors", title: "Billing mistakes",
    body: (
      <>
        <p>
          If we charge you twice for the same thing, charge the wrong amount, or keep charging after you cancelled, we fix it. We return the
          amount charged in error to your original payment method. That is a correction of our mistake, not a refund.
        </p>
        <p>Tell us within 60 days of the charge so we can check it against our records and our payment processor&apos;s.</p>
      </>
    ),
  },
  {
    id: "chargebacks", title: "Before you dispute a charge",
    body: (
      <p>
        Please contact us before you ask your bank to reverse a charge. A chargeback for a valid charge can lead to the account being
        suspended while it is open, as the <Link href="/legal/terms#failed-payments">Terms of Service</Link> explain.
      </p>
    ),
  },
  {
    id: "contact", title: "How to reach us",
    body: (
      <>
        <p>Email {mail("Billing question")} from the address on your account. Include:</p>
        <ul>
          <li>the invoice number, or the date and amount of the charge;</li>
          <li>your plan; and</li>
          <li>what you think went wrong.</li>
        </ul>
        <p>Never send full card numbers by email. We don&apos;t need them, and our payment processor holds your card details.</p>
      </>
    ),
  },
];
