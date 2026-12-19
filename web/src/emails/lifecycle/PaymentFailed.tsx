import { brand } from "@/lib/brand";
import type { Billing } from "@/lib/plans";
import { defineEmail, hi, type BaseProps } from "../components/define";
import { demoCard, demoUser } from "../components/demo";
import { getPlan, productOf, usd } from "../components/format";
import { Layout, type FooterOptions } from "../components/Layout";
import { textEmail } from "../components/text";
import { routes, url } from "../components/theme";
import { Actions, B, Eyebrow, H1, H2, P, Timeline } from "../components/ui";

export type PaymentFailedProps = BaseProps & {
  planId: string;
  billing: Billing;
  amount: number;
  card: { brand: string; last4: string };
  failedOn: string;
  /** Stripe's decline message, shown as-is if present. */
  reason?: string;
  /** Upcoming retry dates (Stripe Smart Retries schedule). The last one is final. */
  retries: string[];
};

const footer = (p: PaymentFailedProps): FooterOptions => ({ email: p.email, kind: "billing", product: productOf(getPlan(p.planId)) });
const billingUrl = (p: PaymentFailedProps) => url(productOf(getPlan(p.planId)) === "api" ? routes.apiBilling : routes.appBilling);
const subject = (p: PaymentFailedProps) => `We couldn't charge your card for ${brand.name} ${getPlan(p.planId).name}`;
const preheader = (p: PaymentFailedProps) => `Your account still works, but your words won't reset until a payment succeeds. We'll try again on ${p.retries[0]}, or you can update your card now.`;
const stopsWhat = (p: PaymentFailedProps) => (productOf(getPlan(p.planId)) === "api" ? "API requests return 402" : "rewrites stop");
const schedule = (p: PaymentFailedProps) =>
  p.retries.map((d, i) => {
    const last = i === p.retries.length - 1;
    return { when: d, what: last ? `Final try. If it fails, the subscription is cancelled and ${stopsWhat(p)}.` : `We try again${i === 0 ? " automatically" : ""}.`, strong: last };
  });

function PaymentFailed(p: PaymentFailedProps) {
  const plan = getPlan(p.planId);
  return (
    <Layout title={subject(p)} preheader={preheader(p)} label="Billing" footer={footer(p)}>
      <Eyebrow tone="orange">Payment failed</Eyebrow>
      <H1>Your payment didn&apos;t go through</H1>
      <P>
        {hi(p)} on {p.failedOn} we tried to charge <B>{usd(p.amount)}</B> to your {p.card.brand} ending {p.card.last4} for {plan.name}.{" "}
        {p.reason ?? "Your bank declined it."}
      </P>
      <P>Your account keeps working while we retry, but your monthly words don&apos;t reset until the payment succeeds. Updating your card takes about a minute, and we&apos;ll use the new one straight away.</P>
      <Actions primary={{ href: billingUrl(p), label: "Update payment method" }} mt={8} />
      <H2>What happens next</H2>
      <Timeline items={schedule(p)} />
      <P size={14} muted mb={0}>Already updated your card? Then there&apos;s nothing else to do.</P>
    </Layout>
  );
}

export default defineEmail<PaymentFailedProps>({
  id: "payment-failed",
  name: "Payment failed",
  category: "Lifecycle",
  trigger: "Stripe invoice.payment_failed (send on the first failure; Smart Retries' next_payment_attempt gives the next date).",
  subject,
  preheader,
  Component: PaymentFailed,
  text: (p) =>
    textEmail(
      [
        "Your payment didn't go through",
        `${hi(p)} on ${p.failedOn} we tried to charge ${usd(p.amount)} to your ${p.card.brand} ending ${p.card.last4} for ${getPlan(p.planId).name}. ${p.reason ?? "Your bank declined it."}`,
        "Your account keeps working while we retry, but your monthly words don't reset until the payment succeeds. Updating your card takes about a minute, and we'll use the new one straight away.",
        `Update your payment method:\n${billingUrl(p)}`,
        `What happens next\n${schedule(p).map((s) => `${s.when}: ${s.what}`).join("\n")}`,
        "Already updated your card? Then there's nothing else to do.",
      ],
      footer(p),
    ),
  demos: [{ props: { ...demoUser, planId: "api-basic", billing: "monthly", amount: getPlan("api-basic").monthly, card: demoCard, failedOn: "Oct 4, 2026", retries: ["Oct 7", "Oct 11", "Oct 18"] } }],
});
