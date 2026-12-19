import { brand } from "@/lib/brand";
import type { Billing } from "@/lib/plans";
import { defineEmail, hi, type BaseProps } from "../components/define";
import { demoApi, demoCard, demoUser } from "../components/demo";
import { billingLabel, charge, getPlan, productOf, usd } from "../components/format";
import { Layout, type FooterOptions } from "../components/Layout";
import { list, rows, textEmail } from "../components/text";
import { routes, url } from "../components/theme";
import { Actions, B, Bullets, H1, H2, P, Rows } from "../components/ui";

/**
 * Sent ~30 days before an annual plan renews. Several US states (e.g. California, New York, Virginia)
 * require advance notice of automatic renewal for annual terms, with the date, the amount and how to cancel.
 */
export type RenewalReminderProps = BaseProps & {
  planId: string;
  billing: Billing;
  renewsOn: string;
  /** Last day of access if they cancel now. */
  lastDay: string;
  daysBefore: number;
  card: { brand: string; last4: string };
};

const footer = (p: RenewalReminderProps): FooterOptions => ({ email: p.email, kind: "billing", product: productOf(getPlan(p.planId)) });
const billingUrl = (p: RenewalReminderProps) => url(productOf(getPlan(p.planId)) === "api" ? routes.apiBilling : routes.appBilling);
const subject = (p: RenewalReminderProps) => `Your ${brand.name} plan renews on ${p.renewsOn}`;
const preheader = (p: RenewalReminderProps) =>
  `${getPlan(p.planId).name} (${billingLabel(p.billing).toLowerCase()}) renews in ${p.daysBefore} days for ${usd(charge(getPlan(p.planId), p.billing))} plus any tax. Change or cancel before then.`;
const details = (p: RenewalReminderProps): [string, string][] => {
  const plan = getPlan(p.planId);
  return [
    ["Plan", `${plan.name}, billed ${p.billing === "annual" ? "annually" : "monthly"}`],
    ["Renews on", p.renewsOn],
    ["Amount", `${usd(charge(plan, p.billing))} plus any applicable tax`],
    ["Card", `${p.card.brand} ending ${p.card.last4}`],
  ];
};
const choices = (p: RenewalReminderProps) => [
  { lead: "Keep it.", rest: `Do nothing. We'll charge your card on ${p.renewsOn} and send a receipt.` },
  { lead: "Change it.", rest: "Switch plans, or move to monthly billing, in Billing before the renewal date." },
  { lead: "Cancel it.", rest: `Turn off auto-renew in Billing. You keep access until ${p.lastDay} and won't be charged again.` },
];

function RenewalReminder(p: RenewalReminderProps) {
  const plan = getPlan(p.planId);
  return (
    <Layout title={subject(p)} preheader={preheader(p)} label="Renewal notice" footer={footer(p)}>
      <H1>Your plan renews in {p.daysBefore} days</H1>
      <P>
        {hi(p)} your {plan.name} plan renews automatically on <B>{p.renewsOn}</B>. We&apos;ll charge {usd(charge(plan, p.billing))}, plus any applicable tax, to your {p.card.brand} ending {p.card.last4}.
      </P>
      <Rows rows={details(p)} />
      <H2 mt={8}>Your options</H2>
      <Bullets items={choices(p).map((ch) => <><B>{ch.lead}</B> {ch.rest}</>)} />
      <Actions primary={{ href: billingUrl(p), label: "Review my plan" }} mt={8} />
      <P size={13} muted mt={24} mb={0}>
        All payments are final, so make any change before {p.renewsOn}. We send this notice because your plan renews automatically.
      </P>
    </Layout>
  );
}

export default defineEmail<RenewalReminderProps>({
  id: "renewal-reminder",
  name: "Annual renewal reminder",
  category: "Lifecycle",
  trigger: "Stripe invoice.upcoming (set 'Upcoming renewal events' to 30 days in Stripe Billing settings), annual subscriptions only.",
  subject,
  preheader,
  Component: RenewalReminder,
  text: (p) =>
    textEmail(
      [
        `Your plan renews in ${p.daysBefore} days`,
        `${hi(p)} your ${getPlan(p.planId).name} plan renews automatically on ${p.renewsOn}. We'll charge ${usd(charge(getPlan(p.planId), p.billing))}, plus any applicable tax, to your ${p.card.brand} ending ${p.card.last4}.`,
        rows(details(p)),
        `Your options\n${list(choices(p).map((ch) => `${ch.lead} ${ch.rest}`))}`,
        `Review your plan:\n${billingUrl(p)}`,
        `All payments are final, so make any change before ${p.renewsOn}. We send this notice because your plan renews automatically.`,
      ],
      footer(p),
    ),
  demos: [{ props: { ...demoUser, planId: demoApi.planId, billing: demoApi.billing, renewsOn: demoApi.renews, lastDay: "Sep 13, 2027", daysBefore: 30, card: demoCard } }],
});
