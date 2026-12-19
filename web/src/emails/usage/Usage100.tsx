import { brand } from "@/lib/brand";
import { defineEmail, hi } from "../components/define";
import { demoApi, demoUser } from "../components/demo";
import { num } from "../components/format";
import { Layout } from "../components/Layout";
import { textEmail } from "../components/text";
import { c, font } from "../components/theme";
import { B, Eyebrow, H1, H2, Meter, Option, P } from "../components/ui";
import { breakEvenLine, capList, Code402, daysBetween, MeterLabel, upgradeLine, usageCtx, usageFooter, type UsageBase } from "./shared";

export type Usage100Props = UsageBase & {
  /** When the allowance ran out, formatted with time zone. */
  ranOutAt: string;
  /** "today", used to count days to the reset. */
  today: string;
};

const subject = (p: Usage100Props) => {
  const x = usageCtx(p);
  return x.api ? `API words used up: requests return 402 until ${x.resetsShort}` : `You've used all your words until ${x.resetsShort}`;
};
const preheader = () => "Upgrade, switch on pay-as-you-go, or wait for the reset. Here's what each one costs.";

/** The three choices, as data, so HTML and text say exactly the same thing. */
function choices(p: Usage100Props) {
  const x = usageCtx(p);
  const a = x.next
    ? {
        title: `Upgrade to ${x.next.name}`,
        body: `${upgradeLine(x.next, p.billing)}. The extra words are there straight away, and you pay only the prorated difference for the time left on your plan.`,
        action: { href: x.billingUrl, label: `Upgrade to ${x.next.name}` },
      }
    : {
        title: "Move to Enterprise",
        body: "Volume pricing above 1M words a month, custom rate limits, invoice billing and a security questionnaire on request.",
        action: { href: `mailto:${brand.supportEmail}?subject=Enterprise`, label: "Talk to us" },
      };
  const b = {
    title: "Turn on pay-as-you-go",
    body: `Keep working past your allowance at ${x.rate}. You set a monthly cap (${capList(x.caps)}) so the bill can't run away. It's billed once a month, after the fact, and you can switch it off any time.`,
    honest: breakEvenLine(x.next, x.breakEven),
    action: { href: x.overageUrl, label: "Turn on pay-as-you-go" },
  };
  const cWait = {
    title: "Wait for the reset",
    body: `Do nothing. Your ${num(x.allowance)} words come back on ${p.resetsOn}, and nothing extra is charged.`,
  };
  return { a, b, c: cWait };
}

function Usage100(p: Usage100Props) {
  const x = usageCtx(p);
  const days = daysBetween(p.today, p.resetsOn);
  const ch = choices(p);
  return (
    <Layout title={subject(p)} preheader={preheader()} label={x.api ? "API usage" : "Usage"} footer={usageFooter(p)}>
      <Eyebrow tone="orange">100% used</Eyebrow>
      {x.api ? (
        <>
          <H1>Your API words are used up for this month</H1>
          <P>
            {hi(p)} {x.who} has used all {num(x.allowance)} words on {x.plan.name}. Since {p.ranOutAt}, requests to <B>/rewrite</B> and <B>/detect</B> return <Code402 />. Those requests do no work and aren&apos;t billed.
          </P>
        </>
      ) : (
        <>
          <H1>You&apos;ve used all {num(x.allowance)} words for this month</H1>
          <P>
            {hi(p)} rewrites and detection are paused until your words reset on <B>{p.resetsOn}</B>{days !== null && days > 0 ? `, in ${days} day${days === 1 ? "" : "s"}` : ""}. Your voice profiles and settings are untouched.
          </P>
        </>
      )}
      <MeterLabel used={x.allowance} total={x.allowance} percent={100} tone="orange" />
      <Meter value={100} tone="orange" />
      <H2>You have three options</H2>
      <Option label="Option A" title={ch.a.title} action={ch.a.action}>{ch.a.body}</Option>
      <Option label="Option B" title={ch.b.title} action={{ ...ch.b.action, variant: "secondary" }}>
        {ch.b.body}
        {ch.b.honest && (
          <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%" style={{ marginTop: 14, borderCollapse: "separate" }}>
            <tbody>
              <tr>
                <td className="e-mist" style={{ padding: "12px 14px", backgroundColor: c.mist, border: `1px solid ${c.mistLine}`, borderRadius: 10, fontFamily: font.body, fontSize: 14, lineHeight: "21px", color: c.body }}>
                  <span className="e-ink" style={{ color: c.ink, fontWeight: 600 }}>The honest math: </span>
                  <span className="e-body">{ch.b.honest}</span>
                </td>
              </tr>
            </tbody>
          </table>
        )}
      </Option>
      <Option label="Option C" title={ch.c.title}>{ch.c.body}</Option>
      <P size={13} muted mt={16} mb={0}>
        {x.api
          ? "Usage is counted per organization across all keys. Detect counts 1 word per 5 scanned. Pay-as-you-go is off unless someone on your team turns it on."
          : "Detect counts 1 word per 5 scanned. Pay-as-you-go is off unless you turn it on."}
      </P>
    </Layout>
  );
}

export default defineEmail<Usage100Props>({
  id: "usage-100",
  name: "100% of words used",
  category: "Usage and upgrades",
  trigger: "Usage meter reaches 100% of the allowance with pay-as-you-go off (first request refused with 402 insufficient_words). Once per period.",
  subject,
  preheader,
  Component: Usage100,
  text: (p) => {
    const x = usageCtx(p);
    const ch = choices(p);
    return textEmail(
      [
        x.api ? "Your API words are used up for this month" : `You've used all ${num(x.allowance)} words for this month`,
        x.api
          ? `${hi(p)} ${x.who} has used all ${num(x.allowance)} words on ${x.plan.name}. Since ${p.ranOutAt}, requests to /rewrite and /detect return 402 insufficient_words. Those requests do no work and aren't billed.`
          : `${hi(p)} rewrites and detection are paused until your words reset on ${p.resetsOn}. Your voice profiles and settings are untouched.`,
        "You have three options.",
        `OPTION A: ${ch.a.title}\n${ch.a.body}\n${ch.a.action.href}`,
        `OPTION B: ${ch.b.title}\n${ch.b.body}${ch.b.honest ? `\nThe honest math: ${ch.b.honest}` : ""}\n${ch.b.action.href}`,
        `OPTION C: ${ch.c.title}\n${ch.c.body}`,
        x.api ? "Usage is counted per organization across all keys. Detect counts 1 word per 5 scanned." : "Detect counts 1 word per 5 scanned.",
      ],
      usageFooter(p),
    );
  },
  demos: [
    { key: "api", label: "API", props: { ...demoUser, org: demoUser.org, planId: demoApi.planId, billing: demoApi.billing, resetsOn: demoApi.resets, ranOutAt: "Oct 4, 2026 at 2:12 PM UTC", today: "Oct 4, 2026" } },
  ],
});
