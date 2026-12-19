import { overageRate, price } from "@/lib/plans";
import { brand } from "@/lib/brand";
import { defineEmail } from "../components/define";
import { demoApi, demoCard, demoUser } from "../components/demo";
import { num, usd } from "../components/format";
import { Layout } from "../components/Layout";
import { rows, textEmail } from "../components/text";
import { Actions, Amount, Callout, H1, P, Rows } from "../components/ui";
import { usageCtx, usageFooter, type UsageBase } from "./shared";

export type OverageSummaryProps = UsageBase & {
  /** The month the words were used, e.g. "September 2026". */
  month: string;
  extraWords: number;
  /**
   * Words billed: each request's extra words rounded up to the next 1,000, then added up. Take it from the
   * overage invoice (engine overage_charges), never from extraWords, which can only be rounded once on the total.
   */
  billedWords: number;
  invoiceNumber: string;
  invoiceDate: string;
  invoiceUrl: string;
  card: { brand: string; last4: string };
};

/** Whole 1,000s, never fewer than the total rounded up, so the summary can't show less than the invoice. */
const billedUnits = (p: OverageSummaryProps) => Math.max(Math.ceil(p.billedWords / 1000), Math.ceil(p.extraWords / 1000)) * 1000;
const amount = (p: OverageSummaryProps) => (p.extraWords > 0 ? (billedUnits(p) / 1000) * (overageRate(usageCtx(p).plan) ?? 0) : 0);
const monthName = (p: OverageSummaryProps) => p.month.split(" ")[0];
const subject = (p: OverageSummaryProps) => `Your ${monthName(p)} pay-as-you-go: ${num(p.extraWords)} extra words, ${usd(amount(p))}`;
const preheader = (p: OverageSummaryProps) => `It's on a separate invoice dated ${p.invoiceDate.replace(/, \d{4}$/, "")}. Here's the breakdown, and whether upgrading would have been cheaper.`;
const lines = (p: OverageSummaryProps): [string, string][] => {
  const x = usageCtx(p);
  return [
    ["Plan words", `${num(x.allowance)} of ${num(x.allowance)} used`],
    ["Extra words", num(p.extraWords)],
    ["Billed as", `${num(billedUnits(p))} words (each request rounded up to the next 1,000)`],
    ["Rate", x.rate],
    ["Pay-as-you-go total", usd(amount(p))],
  ];
};
/** The honest comparison: what the next plan would have cost on top of this one, for the same month. */
function comparison(p: OverageSummaryProps) {
  const x = usageCtx(p);
  if (!x.next || x.breakEven === null) return null;
  const upgradeCost = price(x.next, p.billing) - price(x.plan, p.billing);
  const fits = x.next.words === null || x.allowance + p.extraWords <= x.next.words;
  if (p.extraWords > x.breakEven && fits) {
    return {
      tone: "mist" as const,
      title: `${x.next.name} would have cost less this month`,
      body: `Moving up to ${x.next.name} costs ${usd(upgradeCost)} a month more than ${x.plan.name}${p.billing === "annual" ? " (billed annually)" : ""}, and its words would have covered all of this. If months like this are normal for you, upgrading saves about ${usd(amount(p) - upgradeCost)} a month.`,
      cta: { href: x.billingUrl, label: `Compare with ${x.next.name}` },
    };
  }
  return {
    tone: "green" as const,
    title: "Pay-as-you-go was the cheaper choice",
    body: `Upgrading to ${x.next.name} would have cost ${usd(upgradeCost)} more this month. It only pays off past ${num(x.breakEven)} extra words.`,
    cta: null,
  };
}

function OverageSummary(p: OverageSummaryProps) {
  const cmp = comparison(p);
  return (
    <Layout title={subject(p)} preheader={preheader(p)} label="Billing" footer={usageFooter(p, "billing")}>
      <H1>{p.month}: pay-as-you-go summary</H1>
      <Amount value={usd(amount(p))} caption={<>On invoice {p.invoiceNumber}, charged {p.invoiceDate} to {p.card.brand} ending {p.card.last4}</>} />
      <Rows rows={lines(p)} strongLast mt={20} />
      {cmp && <Callout title={cmp.title} tone={cmp.tone}>{cmp.body}</Callout>}
      <Actions primary={{ href: p.invoiceUrl, label: "View invoice" }} secondary={cmp?.cta ?? undefined} mt={8} />
      <P size={13} muted mt={24} mb={0}>
        We count words, not text: usage records hold dates, word counts and status codes, never what you wrote. All payments are final.
      </P>
    </Layout>
  );
}

export default defineEmail<OverageSummaryProps>({
  id: "overage-summary",
  name: "Monthly pay-as-you-go summary",
  category: "Usage and upgrades",
  trigger: "Stripe invoice.finalized for the separate pay-as-you-go invoice the engine creates after an allowance period closes. Not sent yet: no product emails are wired up.",
  subject,
  preheader,
  Component: OverageSummary,
  text: (p) => {
    const cmp = comparison(p);
    return textEmail(
      [
        `${p.month}: pay-as-you-go summary`,
        `${usd(amount(p))} on invoice ${p.invoiceNumber}, charged ${p.invoiceDate} to ${p.card.brand} ending ${p.card.last4}.`,
        rows(lines(p)),
        cmp && `${cmp.title}\n${cmp.body}${cmp.cta ? `\n${cmp.cta.href}` : ""}`,
        `View invoice:\n${p.invoiceUrl}`,
        "We count words, not text: usage records hold dates, word counts and status codes, never what you wrote. All payments are final.",
      ],
      usageFooter(p, "billing"),
    );
  },
  demos: [
    { key: "api", label: "API", props: { ...demoUser, org: demoUser.org, planId: demoApi.planId, billing: demoApi.billing, resetsOn: demoApi.resets, month: "September 2026", extraWords: 341_200, billedWords: 368_000, invoiceNumber: "INV-2026-0022", invoiceDate: "Oct 14, 2026", invoiceUrl: `https://${brand.domain}/dashboard/billing#INV-2026-0022`, card: demoCard } },
  ],
});
