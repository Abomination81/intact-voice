import { defineEmail, hi } from "../components/define";
import { demoApi, demoCard, demoUser } from "../components/demo";
import { num, usd, wordsForCap } from "../components/format";
import { Layout } from "../components/Layout";
import { list, rows, textEmail } from "../components/text";
import { Actions, Bullets, Callout, Eyebrow, H1, H2, P, Rows } from "../components/ui";
import { breakEvenLine, usageCtx, usageFooter, type UsageBase } from "./shared";

export type OverageOnProps = UsageBase & {
  cap: number;
  /** Who switched it on (matters for API teams). */
  enabledBy: string;
  enabledAt: string;
  card: { brand: string; last4: string };
};

const subject = () => "Pay-as-you-go is on";
const preheader = (p: OverageOnProps) => {
  const x = usageCtx(p);
  return `${x.rate} past your plan's words, capped at ${usd(p.cap, false)} a month. Billed monthly, after the fact.`;
};
const details = (p: OverageOnProps): [string, string][] => {
  const x = usageCtx(p);
  return [
    ["Rate", x.rate],
    ["Monthly cap", `${usd(p.cap)} (about ${num(wordsForCap(x.plan, p.cap))} words)`],
    ["Billed", `Monthly, in arrears, to ${p.card.brand} ending ${p.card.last4}`],
    ["Turned on by", `${p.enabledBy}, ${p.enabledAt}`],
  ];
};
const how = (p: OverageOnProps) => {
  const x = usageCtx(p);
  return [
    `Your plan's ${num(x.allowance)} words are always used first. Pay-as-you-go only starts once they're gone.`,
    x.api
      ? `When the cap is reached, requests return 402 insufficient_words until your words reset. You can raise the cap any time.`
      : `When the cap is reached, rewrites pause until your words reset. You can raise the cap any time.`,
    "Extra words are counted per started 1,000 on each request. After your period closes, they're billed on a separate invoice that shows how many words went over.",
    "Detect counts 1 word per 5 scanned, same as your plan.",
  ];
};
const offLine = (p: OverageOnProps) =>
  `To turn it off, go to Billing, then Pay-as-you-go. Extra words used before you switch it off are still billed.${usageCtx(p).api ? " Once it's off, requests past the allowance return 402 again." : ""}`;

function OverageOn(p: OverageOnProps) {
  const x = usageCtx(p);
  const be = breakEvenLine(x.next, x.breakEven);
  return (
    <Layout title={subject()} preheader={preheader(p)} label="Billing" footer={usageFooter(p, "billing")}>
      <Eyebrow tone="green">Turned on</Eyebrow>
      <H1>Pay-as-you-go is on</H1>
      <P>
        {hi(p)} {x.api ? `when ${x.who} goes past its ${num(x.allowance)} monthly words, requests keep working` : `when you go past your ${num(x.allowance)} monthly words, rewrites keep working`} and the extra words are billed at {x.rate}.
      </P>
      <Rows rows={details(p)} />
      <H2 mt={8}>How it works</H2>
      <Bullets items={how(p)} />
      {be && <Callout title="When upgrading is cheaper">{be} If that starts happening most months, the bigger plan is the better deal. Each monthly summary shows you the comparison.</Callout>}
      <P>{offLine(p)}</P>
      <Actions primary={{ href: x.overageUrl, label: "Manage pay-as-you-go" }} mt={8} />
    </Layout>
  );
}

export default defineEmail<OverageOnProps>({
  id: "overage-on",
  name: "Pay-as-you-go turned on",
  category: "Usage and upgrades",
  trigger: "Pay-as-you-go switched on in Billing (our API: PATCH /billing/overage enabled=true). Sent to the account owner and the person who changed it.",
  subject,
  preheader,
  Component: OverageOn,
  text: (p) => {
    const x = usageCtx(p);
    const be = breakEvenLine(x.next, x.breakEven);
    return textEmail(
      [
        "Pay-as-you-go is on",
        `${hi(p)} ${x.api ? `when ${x.who} goes past its ${num(x.allowance)} monthly words, requests keep working` : `when you go past your ${num(x.allowance)} monthly words, rewrites keep working`} and the extra words are billed at ${x.rate}.`,
        rows(details(p)),
        `How it works\n${list(how(p))}`,
        be && `When upgrading is cheaper: ${be}`,
        offLine(p),
        `Manage pay-as-you-go:\n${x.overageUrl}`,
      ],
      usageFooter(p, "billing"),
    );
  },
  demos: [
    { key: "api", label: "API", props: { ...demoUser, org: demoUser.org, planId: demoApi.planId, billing: demoApi.billing, resetsOn: demoApi.resets, cap: 250, enabledBy: demoUser.name, enabledAt: "Oct 4, 2026", card: demoCard } },
  ],
});
