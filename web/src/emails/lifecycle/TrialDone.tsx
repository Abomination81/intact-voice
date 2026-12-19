import { appPlans, price, usd } from "@/lib/plans";
import { defineEmail } from "../components/define";
import { Layout } from "../components/Layout";
import { rows, textEmail } from "../components/text";
import { Actions, H1, P, Rows } from "../components/ui";
import { demoFollowUp, followUpFooter, fromPrice, monthsFree, plansUrl, voicesOf, wordsOf, type FollowUpProps } from "./followup";

export type TrialDoneProps = FollowUpProps;

const subject = () => "Keep writing like this";
const preheader = () => `Plans from ${fromPrice} a month. Pro is the one we recommend.`;
const title = "Keep writing like this.";
const body = "That was your free rewrite. A plan gives you the same rewrite every time, with more words and voice profiles that make it sound like you.";
/** Every web app plan, from plans.ts: name (Pro marked Recommended), words and voices, monthly-equivalent price billed yearly. */
const planRows = (): [string, string][] => appPlans.map((p) => [
  `${p.name}${p.highlight === "recommended" ? " (Recommended)" : ""} · ${wordsOf(p)}, ${voicesOf(p)}`,
  `${usd(price(p, "annual"))}/mo`,
]);
const note = `Prices per month, billed yearly (${monthsFree} months free). Monthly billing is available too. Cancel anytime; your plan runs to the end of the period you paid for.`;

function TrialDone(p: TrialDoneProps) {
  return (
    <Layout title={subject()} preheader={preheader()} footer={followUpFooter(p)}>
      <H1>{title}</H1>
      <P>{body}</P>
      <Rows rows={planRows()} labelWidth="70%" />
      <P muted size={13}>{note}</P>
      <Actions primary={{ href: plansUrl, label: "Choose a plan" }} mt={16} mb={0} />
    </Layout>
  );
}

export default defineEmail<TrialDoneProps>({
  id: "trial-done",
  name: "Free try used",
  category: "Free try",
  trigger: "T3. About an hour after the free rewrite was charged (at least 6 hours after the previous email), if there's still no plan. Marketing consent.",
  subject,
  preheader,
  Component: TrialDone,
  text: (p) => textEmail([title, body, rows(planRows()), note, `Choose a plan: ${plansUrl}`], followUpFooter(p)),
  demos: [{ props: demoFollowUp }],
});
