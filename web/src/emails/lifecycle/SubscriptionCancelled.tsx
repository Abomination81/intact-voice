import { brand } from "@/lib/brand";
import type { Billing } from "@/lib/plans";
import { defineEmail, hi, type BaseProps } from "../components/define";
import { demoApi, demoUser } from "../components/demo";
import { getPlan, productOf } from "../components/format";
import { Layout, type FooterOptions } from "../components/Layout";
import { textEmail } from "../components/text";
import { routes, url } from "../components/theme";
import { Actions, B, H1, H2, P, Timeline } from "../components/ui";

export type SubscriptionCancelledProps = BaseProps & {
  planId: string;
  billing: Billing;
  cancelledOn: string;
  /** Last day of access (end of the paid period). */
  accessUntil: string;
  /** Day after accessUntil. */
  endsOn: string;
};

const footer = (p: SubscriptionCancelledProps): FooterOptions => ({ email: p.email, kind: "billing", product: productOf(getPlan(p.planId)) });
const isApi = (p: SubscriptionCancelledProps) => productOf(getPlan(p.planId)) === "api";
const billingUrl = (p: SubscriptionCancelledProps) => url(isApi(p) ? routes.apiBilling : routes.appBilling);
const subject = () => `Your ${brand.name} subscription is cancelled`;
const preheader = (p: SubscriptionCancelledProps) => `You keep ${getPlan(p.planId).name} until ${p.accessUntil}. Nothing more will be charged.`;
const steps = (p: SubscriptionCancelledProps) => [
  { when: "Until then", what: `Everything works as it does today${p.billing === "annual" ? ", and your words still reset each month" : ""}.` },
  { when: p.endsOn, what: isApi(p) ? "API requests are refused until you subscribe again. Your account, keys and voice profiles stay." : "Rewrites and detection stop. Your account and voice profiles stay." },
  { when: "Any time", what: "Resubscribe from Billing and pick up where you left off." },
];

function SubscriptionCancelled(p: SubscriptionCancelledProps) {
  const plan = getPlan(p.planId);
  return (
    <Layout title={subject()} preheader={preheader(p)} label="Billing" footer={footer(p)}>
      <H1>Your subscription is cancelled</H1>
      <P>
        {hi(p)} you cancelled {plan.name} on {p.cancelledOn}. You keep full access until <B>{p.accessUntil}</B>, and you won&apos;t be charged again.
      </P>
      <H2 mt={20}>What happens next</H2>
      <Timeline items={steps(p)} />
      <P>Changed your mind? Turn auto-renew back on before {p.accessUntil} and nothing changes.</P>
      <Actions primary={{ href: billingUrl(p), label: `Keep ${plan.name}` }} mt={8} />
      <P size={13} muted mt={24} mb={0}>
        All payments are final, so there&apos;s no refund for the rest of the period. That&apos;s why your access runs until it ends. Want your account gone too? Write to support and we&apos;ll delete it.
      </P>
    </Layout>
  );
}

export default defineEmail<SubscriptionCancelledProps>({
  id: "subscription-cancelled",
  name: "Subscription cancelled",
  category: "Lifecycle",
  trigger: "Stripe customer.subscription.updated with cancel_at_period_end=true (sent when they cancel). customer.subscription.deleted at period end needs no email.",
  subject,
  preheader,
  Component: SubscriptionCancelled,
  text: (p) =>
    textEmail(
      [
        "Your subscription is cancelled",
        `${hi(p)} you cancelled ${getPlan(p.planId).name} on ${p.cancelledOn}. You keep full access until ${p.accessUntil}, and you won't be charged again.`,
        `What happens next\n${steps(p).map((s) => `${s.when}: ${s.what}`).join("\n")}`,
        `Changed your mind? Turn auto-renew back on before ${p.accessUntil} and nothing changes:\n${billingUrl(p)}`,
        "All payments are final, so there's no refund for the rest of the period. That's why your access runs until it ends. Want your account gone too? Write to support and we'll delete it.",
      ],
      footer(p),
    ),
  demos: [{ props: { ...demoUser, planId: demoApi.planId, billing: demoApi.billing, cancelledOn: "Oct 4, 2026", accessUntil: "Sep 13, 2027", endsOn: demoApi.renews } }],
});
