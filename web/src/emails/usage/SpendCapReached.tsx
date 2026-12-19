import { overageCost } from "@/lib/plans";
import { defineEmail, hi } from "../components/define";
import { demoApi, demoUser } from "../components/demo";
import { num, usd } from "../components/format";
import { Layout } from "../components/Layout";
import { rows, textEmail } from "../components/text";
import { B, Eyebrow, H1, H2, Option, P, Rows } from "../components/ui";
import { capList, Code402, pausedLine, upgradeLine, usageCtx, usageFooter, type UsageBase } from "./shared";

export type SpendCapReachedProps = UsageBase & {
  cap: number;
  /** Extra words used this month past the allowance. */
  extraWords: number;
  /** Pay-as-you-go charged so far this period, in dollars (sum of engine overage_charges; each request is rounded up to the next 1,000 words). */
  spentUsd?: number;
};

const subject = (p: SpendCapReachedProps) => {
  const x = usageCtx(p);
  return x.api ? `Pay-as-you-go cap reached: requests return 402 until ${x.resetsShort}` : `You've reached your ${usd(p.cap, false)} pay-as-you-go cap`;
};
const preheader = (p: SpendCapReachedProps) => {
  const x = usageCtx(p);
  return `${x.api ? "Requests are" : "Rewrites are"} paused until ${x.resetsShort}. Raise the cap or upgrade to keep going.`;
};
/** Per-request rounding makes the real charge higher than rounding the total once, so prefer the recorded amount. */
const spent = (p: SpendCapReachedProps) => Math.max(p.spentUsd ?? 0, overageCost(usageCtx(p).plan, p.extraWords));
const summary = (p: SpendCapReachedProps): [string, string][] => {
  const x = usageCtx(p);
  return [
    ["Plan words", `${num(x.allowance)} of ${num(x.allowance)} used`],
    ["Extra words", num(p.extraWords)],
    ["Pay-as-you-go so far", `${usd(spent(p))} of ${usd(p.cap)} cap`],
    ["Words reset", p.resetsOn],
  ];
};
function choices(p: SpendCapReachedProps) {
  const x = usageCtx(p);
  const higher = x.caps.filter((c) => c > p.cap);
  const total = x.allowance + p.extraWords;
  const upgradeCheaper = x.breakEven !== null && p.extraWords > x.breakEven;
  return {
    raise: higher.length
      ? { title: "Raise your cap", body: `Pick a higher monthly cap (${capList(higher)}). ${x.api ? "Requests" : "Rewrites"} start working again straight away.`, action: { href: x.overageUrl, label: "Raise my cap" } }
      : null,
    upgrade: x.next
      ? {
          title: `Upgrade to ${x.next.name}`,
          body: `${upgradeLine(x.next, p.billing)}. You've used ${num(total)} words this month${x.next.words ? `; ${x.next.name} includes ${num(x.next.words)}` : ""}.${upgradeCheaper ? " At this volume, upgrading costs less than pay-as-you-go." : ""}`,
          action: { href: x.billingUrl, label: `Upgrade to ${x.next.name}` },
          tag: upgradeCheaper ? "Cheaper at your volume" : undefined,
        }
      : null,
    wait: { title: "Wait for the reset", body: `Do nothing. Your words come back on ${p.resetsOn}. The ${usd(spent(p))} already used is billed on a separate invoice after this period closes.` },
  };
}

function SpendCapReached(p: SpendCapReachedProps) {
  const x = usageCtx(p);
  const ch = choices(p);
  const upFirst = !!ch.upgrade?.tag;
  const up = ch.upgrade && <Option label={upFirst ? "Option A" : "Option B"} title={ch.upgrade.title} tag={ch.upgrade.tag} action={{ ...ch.upgrade.action, variant: upFirst ? "primary" : "secondary" }}>{ch.upgrade.body}</Option>;
  const raise = ch.raise && <Option label={upFirst ? "Option B" : "Option A"} title={ch.raise.title} action={{ ...ch.raise.action, variant: upFirst ? "secondary" : "primary" }}>{ch.raise.body}</Option>;
  return (
    <Layout title={subject(p)} preheader={preheader(p)} label={x.api ? "API usage" : "Usage"} footer={usageFooter(p)}>
      <Eyebrow tone="orange">Cap reached</Eyebrow>
      <H1>You&apos;ve reached your pay-as-you-go cap</H1>
      <P>
        {hi(p)} this month {x.api ? `${x.who} has` : "you've"} used <B>{num(p.extraWords)}</B> words past {x.plan.name}&apos;s allowance, and the next 1,000 would take you past your {usd(p.cap)} cap. So {x.api ? <>requests now return <Code402 /></> : "rewrites are paused"} until {p.resetsOn}. You won&apos;t be charged more than you agreed to.
      </P>
      <Rows rows={summary(p)} />
      <H2 mt={8}>To keep going</H2>
      {upFirst ? <>{up}{raise}</> : <>{raise}{up}</>}
      <Option label={ch.raise && ch.upgrade ? "Option C" : "Option B"} title={ch.wait.title}>{ch.wait.body}</Option>
    </Layout>
  );
}

export default defineEmail<SpendCapReachedProps>({
  id: "spend-cap-reached",
  name: "Spend cap reached",
  category: "Usage and upgrades",
  trigger: "Pay-as-you-go on and the next billable 1,000 words would exceed the monthly cap (request refused with 402 insufficient_words). Once per period.",
  subject,
  preheader,
  Component: SpendCapReached,
  text: (p) => {
    const x = usageCtx(p);
    const ch = choices(p);
    const opts = [ch.upgrade?.tag ? ch.upgrade : ch.raise, ch.upgrade?.tag ? ch.raise : ch.upgrade].filter(Boolean) as { title: string; body: string; action: { href: string } }[];
    return textEmail(
      [
        "You've reached your pay-as-you-go cap",
        `${hi(p)} this month ${x.api ? `${x.who} has` : "you've"} used ${num(p.extraWords)} words past ${x.plan.name}'s allowance, and the next 1,000 would take you past your ${usd(p.cap)} cap. So ${pausedLine(x.api, p.resetsOn)}. You won't be charged more than you agreed to.`,
        rows(summary(p)),
        "To keep going:",
        ...opts.map((o, i) => `OPTION ${"AB"[i]}: ${o.title}\n${o.body}\n${o.action.href}`),
        `OPTION ${"ABC"[opts.length]}: ${ch.wait.title}\n${ch.wait.body}`,
      ],
      usageFooter(p),
    );
  },
  demos: [
    { key: "api", label: "API", props: { ...demoUser, org: demoUser.org, planId: demoApi.planId, billing: demoApi.billing, resetsOn: demoApi.resets, cap: 250, extraWords: 453_600 } },
  ],
});
