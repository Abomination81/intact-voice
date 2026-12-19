import { brand } from "@/lib/brand";
import { defineEmail, hi } from "../components/define";
import { demoApi, demoUser } from "../components/demo";
import { num, pct, usd, wordsForCap } from "../components/format";
import { Layout } from "../components/Layout";
import { textEmail } from "../components/text";
import { A, Actions, B, H1, H2, Meter, MiniCard, P, Pair, Stats } from "../components/ui";
import { capList, Code402, daysBetween, MeterLabel, pausedLine, upgradeLine, usageCtx, usageFooter, type UsageBase } from "./shared";

export type Usage80Props = UsageBase & {
  used: number;
  /** Projected run-out date at the last 7 days' pace. Null when they won't run out before the reset. */
  runsOutOn: string | null;
  /** Pay-as-you-go state, so the email doesn't offer what they already have. */
  overage: { enabled: boolean; cap: number };
};

const subject = (p: Usage80Props) => {
  const x = usageCtx(p);
  const left = num(Math.max(0, x.allowance - p.used));
  return x.api
    ? `API usage at ${pct(p.used, x.allowance)}%: ${left} words left until ${x.resetsShort}`
    : `You've used ${pct(p.used, x.allowance)}% of your words: ${left} left until ${x.resetsShort}`;
};
const preheader = (p: Usage80Props) => {
  const x = usageCtx(p);
  return p.runsOutOn
    ? `At your current pace you'll run out around ${p.runsOutOn.replace(/, \d{4}$/, "")}. Two easy options, or do nothing.`
    : `At your current pace you'll make it to ${x.resetsShort}. Here's what happens if you don't.`;
};

/** Words for the two option cards, shared by HTML and text. */
function options(p: Usage80Props) {
  const x = usageCtx(p);
  const up = x.next
    ? { title: `Move up to ${x.next.name}`, body: `${upgradeLine(x.next, p.billing)}. You pay only the prorated difference.`, link: { href: x.billingUrl, label: "Compare plans" } }
    : { title: "Talk to us about Enterprise", body: "Volume pricing above 1M words a month, plus custom rate limits, invoice billing and a security questionnaire on request.", link: { href: `mailto:${brand.supportEmail}?subject=Enterprise`, label: "Get in touch" } };
  const payg = p.overage.enabled
    ? { title: "Pay-as-you-go is on", body: `Past ${num(x.allowance)} words you're billed ${x.rate}, up to your ${usd(p.overage.cap, false)} cap (about ${num(wordsForCap(x.plan, p.overage.cap))} words).`, link: { href: x.overageUrl, label: "Change the cap" } }
    : { title: "Turn on pay-as-you-go", body: `${x.rate}, only if you go over. You pick a monthly cap: ${capList(x.caps)}.`, link: { href: x.overageUrl, label: "Set it up" } };
  return { up, payg };
}

function Usage80(p: Usage80Props) {
  const x = usageCtx(p);
  const percent = pct(p.used, x.allowance);
  const left = Math.max(0, x.allowance - p.used);
  const early = p.runsOutOn ? daysBetween(p.runsOutOn, p.resetsOn) : null;
  const o = options(p);
  return (
    <Layout title={subject(p)} preheader={preheader(p)} label={x.api ? "API usage" : "Usage"} footer={usageFooter(p)}>
      <H1>{x.api ? `${x.who} has used ${percent}% of this month's API words` : `You've used ${percent}% of this month's words`}</H1>
      <P>
        {hi(p)} {x.api ? <>{x.plan.name} includes {num(x.allowance)} words a month. </> : null}
        {p.runsOutOn ? (
          <>{x.api ? "At" : "at"} your current pace you&apos;ll run out around <B>{p.runsOutOn.replace(/, \d{4}$/, "")}</B>{early && early > 0 ? `, ${early} day${early === 1 ? "" : "s"} before your words reset` : ""}.</>
        ) : (
          <>{x.api ? "At" : "at"} your current pace you&apos;ll make it to the reset on {x.resetsShort}.</>
        )}
      </P>
      <MeterLabel used={p.used} total={x.allowance} percent={percent} />
      <Meter value={percent} />
      <Stats
        items={[
          { label: "Words left", value: num(left) },
          { label: "Resets", value: x.resetsShort, note: "back to " + num(x.allowance) },
          { label: "Runs out", value: p.runsOutOn ? `≈ ${p.runsOutOn.replace(/, \d{4}$/, "")}` : "Not before reset", note: "at your current pace" },
        ]}
      />
      <H2>If you need more</H2>
      <P mb={4}>Two ways to get more words. If this month was unusual, you may not need either.</P>
      <Pair left={<MiniCard title={o.up.title} link={o.up.link}>{o.up.body}</MiniCard>} right={<MiniCard title={o.payg.title} link={o.payg.link}>{o.payg.body}</MiniCard>} />
      <P mt={16}>
        {p.overage.enabled ? (
          <>Once the {usd(p.overage.cap, false)} cap is reached, {x.api ? <>requests return <Code402 /> until {x.resetsShort}</> : <>rewrites pause until {x.resetsShort}</>}.</>
        ) : x.api ? (
          <>Or do nothing. If the words run out, requests return <Code402 /> until {x.resetsShort}, and nothing extra is charged.</>
        ) : (
          <>Or do nothing. If you run out, rewrites pause until {x.resetsShort}, and nothing extra is charged.</>
        )}
      </P>
      <Actions primary={{ href: x.usageUrl, label: x.api ? "View usage in the dashboard" : "View usage" }} mt={8} />
      {x.api && (
        <P size={13} muted mt={20} mb={0}>
          Usage is counted per organization across all keys. Detect counts 1 word per 5 scanned. <A href={x.usageUrl}>See it by key</A>.
        </P>
      )}
    </Layout>
  );
}

export default defineEmail<Usage80Props>({
  id: "usage-80",
  name: "80% of words used",
  category: "Usage and upgrades",
  trigger: "Usage meter crosses 80% of the monthly allowance (once per period; checked after each billed request).",
  subject,
  preheader,
  Component: Usage80,
  text: (p) => {
    const x = usageCtx(p);
    const o = options(p);
    const left = Math.max(0, x.allowance - p.used);
    return textEmail(
      [
        x.api ? `${x.who} has used ${pct(p.used, x.allowance)}% of this month's API words` : `You've used ${pct(p.used, x.allowance)}% of this month's words`,
        `${hi(p)} ${num(p.used)} of ${num(x.allowance)} words used. ${num(left)} left. Words reset on ${p.resetsOn}.`,
        p.runsOutOn ? `At your current pace you'll run out around ${p.runsOutOn}.` : `At your current pace you'll make it to the reset on ${x.resetsShort}.`,
        `If you need more, there are two ways to get more words:\n\n- ${o.up.title}: ${o.up.body}\n  ${o.up.link.href}\n\n- ${o.payg.title}: ${o.payg.body}\n  ${o.payg.link.href}`,
        p.overage.enabled
          ? `Once the ${usd(p.overage.cap, false)} cap is reached, ${pausedLine(x.api, x.resetsShort)}.`
          : `Or do nothing. If the words run out, ${pausedLine(x.api, x.resetsShort)}, and nothing extra is charged.`,
        `View usage:\n${x.usageUrl}`,
      ],
      usageFooter(p),
    );
  },
  demos: [
    { key: "api", label: "API", props: { ...demoUser, org: demoUser.org, planId: demoApi.planId, billing: demoApi.billing, resetsOn: demoApi.resets, used: 486_200, runsOutOn: "Oct 11, 2026", overage: { enabled: false, cap: 100 } } },
  ],
});
