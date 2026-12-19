import type { ReactNode } from "react";
import { brand } from "@/lib/brand";
import { dataPolicy } from "@/lib/policy";
import type { Billing } from "@/lib/plans";
import { defineEmail, type BaseProps } from "../components/define";
import { demoApi, demoCard, demoUser } from "../components/demo";
import { billingLabel, charge, getPlan, num, productOf, usd } from "../components/format";
import { Layout, type FooterOptions } from "../components/Layout";
import { rows, textEmail } from "../components/text";
import { c, font } from "../components/theme";
import { Actions, Amount, H1, P, Rows } from "../components/ui";

export type ReceiptProps = BaseProps & {
  /** First payment or a renewal. Changes the headline only. */
  reason: "new" | "renewal";
  planId: string;
  billing: Billing;
  invoiceNumber: string;
  paidOn: string;
  periodStart: string;
  periodEnd: string;
  /** Stripe Tax result. Omit when no tax applies. */
  tax?: { label: string; amount: number };
  card: { brand: string; last4: string };
  billedTo: string;
  invoiceUrl: string;
  renewsOn: string;
};

const footer = (p: ReceiptProps): FooterOptions => ({ email: p.email, kind: "billing", product: productOf(getPlan(p.planId)) });
const total = (p: ReceiptProps) => charge(getPlan(p.planId), p.billing) + (p.tax?.amount ?? 0);
const subject = (p: ReceiptProps) => `Your ${brand.name} receipt [${p.invoiceNumber}]`;
const preheader = (p: ReceiptProps) => `${usd(total(p))} paid for ${getPlan(p.planId).name} (${billingLabel(p.billing).toLowerCase()}), ${p.periodStart} to ${p.periodEnd}. Thank you.`;
const itemLabel = (p: ReceiptProps) => `${getPlan(p.planId).name} plan, ${billingLabel(p.billing).toLowerCase()}`;
const itemNote = (p: ReceiptProps) => {
  const plan = getPlan(p.planId);
  const words = plan.words ? `${num(plan.words)} words a month` : "Unlimited words (fair use)";
  return p.billing === "annual" ? `2 months free · ${words}` : words;
};
const headline = (p: ReceiptProps) => (p.reason === "renewal" ? "Thanks. Your plan has renewed." : "Thanks. Your subscription is active.");
const meta = (p: ReceiptProps): [string, string][] => [
  ["Invoice", p.invoiceNumber],
  ["Billing period", `${p.periodStart} to ${p.periodEnd}`],
  ["Paid with", `${p.card.brand} ending ${p.card.last4}`],
  ["Billed to", p.billedTo],
];

function Receipt(p: ReceiptProps) {
  const plan = getPlan(p.planId);
  const sub = charge(plan, p.billing);
  const lines: [ReactNode, ReactNode][] = [
    [
      <>
        <span className="e-ink" style={{ color: c.ink, fontWeight: 600 }}>{itemLabel(p)}</span>
        <br />
        <span style={{ fontSize: 13 }}>{itemNote(p)}</span>
      </>,
      usd(sub),
    ],
    ...(p.tax ? ([["Subtotal", usd(sub)], [p.tax.label, usd(p.tax.amount)]] as [string, string][]) : []),
    [<span key="t" className="e-ink" style={{ color: c.ink, fontWeight: 700, fontSize: 15 }}>Total paid</span>, usd(total(p))],
  ];
  return (
    <Layout title={subject(p)} preheader={preheader(p)} label="Receipt" footer={footer(p)}>
      <H1>{headline(p)}</H1>
      <Amount value={usd(total(p))} caption={<>Paid {p.paidOn} · {p.card.brand} ending {p.card.last4}</>} />
      <Rows rows={lines} strongLast labelWidth="70%" mt={20} mb={8} />
      <Rows rows={meta(p)} mt={20} />
      <Actions primary={{ href: p.invoiceUrl, label: "Download invoice (PDF)" }} mt={4} />
      <P size={14} muted mt={24} mb={10}>
        Your plan renews on {p.renewsOn}.{p.billing === "annual" ? " We'll email you 30 days before." : ""} Change or cancel it any time in Billing.
      </P>
      <p className="e-muted" style={{ margin: 0, fontFamily: font.body, fontSize: 13, lineHeight: "20px", color: c.muted }}>{dataPolicy.refunds}</p>
    </Layout>
  );
}

export default defineEmail<ReceiptProps>({
  id: "receipt",
  name: "Subscription confirmed / receipt",
  category: "Lifecycle",
  trigger: "Stripe invoice.paid (billing_reason subscription_create, subscription_cycle or subscription_update). Amounts come from the Stripe invoice, not recomputed.",
  subject,
  preheader,
  Component: Receipt,
  text: (p) =>
    textEmail(
      [
        headline(p),
        `Total paid: ${usd(total(p))} on ${p.paidOn}`,
        rows([
          [`${itemLabel(p)} (${itemNote(p)})`, usd(charge(getPlan(p.planId), p.billing))],
          ...(p.tax ? ([[p.tax.label, usd(p.tax.amount)]] as [string, string][]) : []),
          ["Total paid", usd(total(p))],
        ]),
        rows(meta(p)),
        `Download the invoice (PDF):\n${p.invoiceUrl}`,
        `Your plan renews on ${p.renewsOn}.${p.billing === "annual" ? " We'll email you 30 days before." : ""} Change or cancel it any time in Billing.`,
        dataPolicy.refunds,
      ],
      footer(p),
    ),
  demos: [
    {
      props: {
        ...demoUser,
        reason: "new",
        planId: demoApi.planId,
        billing: demoApi.billing,
        invoiceNumber: "INV-2026-0007",
        paidOn: demoApi.since,
        periodStart: demoApi.since,
        periodEnd: "Sep 13, 2027",
        tax: { label: "Sales tax (8.25%)", amount: 155.93 },
        card: demoCard,
        billedTo: `${demoUser.name}, ${demoUser.org}`,
        invoiceUrl: `https://${brand.domain}/dashboard/billing#INV-2026-0007`,
        renewsOn: demoApi.renews,
      },
    },
  ],
});
