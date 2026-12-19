import { visibleBenchmarks } from "@/lib/benchmarks";
import { defineEmail } from "../components/define";
import { Layout } from "../components/Layout";
import { rows, textEmail } from "../components/text";
import { Actions, H1, P, Rows } from "../components/ui";
import { DATA_LINE, demoFollowUp, followUpFooter, plansUrl, type FollowUpProps } from "./followup";

export type ProofProps = FollowUpProps;

const pctOf = (n: number) => `${n.toLocaleString("en-US", { maximumFractionDigits: 1 })}%`;
/** Detector results from lib/benchmarks.ts (placeholder rows never ship: visibleBenchmarks drops them in production). */
const results = () => visibleBenchmarks();
const tested = () => [...new Set(results().map((r) => r.tested))].join(", ");
const first = () => results()[0];

const subject = () => "What the detectors said";
const preheader = () => (first() ? `${first().detector}: ${pctOf(first().before)} before, ${pctOf(first().after)} after. Our tests, ${tested()}.` : "Every rewrite is fact-checked, and your text is deleted after each job.");
const title = "What the detectors said.";
const intro = () => `We ran AI drafts through ${results().length} detectors, before and after an IntactVoice rewrite. AI-detector score, our tests, ${tested()}:`;
const caveat = "Other drafts and other detectors can score differently.";
const facts = "Every rewrite is fact-checked: numbers, dates and links are compared with your draft in code, and names, quotes and claims by a second review. With the strict check (the default), a rewrite that would change a fact stops, and you aren't charged for it.";
const tableRows = (): [string, string][] => results().map((r) => [r.detector, `${pctOf(r.before)} → ${pctOf(r.after)}`]);

function Proof(p: ProofProps) {
  return (
    <Layout title={subject()} preheader={preheader()} footer={followUpFooter(p)}>
      <H1>{title}</H1>
      {results().length > 0 && <><P>{intro()}</P><Rows rows={[["Detector", "Before → after"], ...tableRows()]} labelWidth="55%" mt={8} mb={8} /><P muted size={13}>{caveat}</P></>}
      <P>{facts}</P>
      <P>{DATA_LINE}</P>
      <Actions primary={{ href: plansUrl, label: "See plans" }} mt={16} mb={0} />
    </Layout>
  );
}

export default defineEmail<ProofProps>({
  id: "proof",
  name: "Detector results",
  category: "Free try",
  trigger: "T5. Six days after sign-up (at least 20 hours after the previous email), no plan. Marketing consent.",
  subject,
  preheader,
  Component: Proof,
  text: (p) => textEmail([title, ...(results().length ? [intro(), rows(tableRows()), caveat] : []), facts, DATA_LINE, `See plans: ${plansUrl}`], followUpFooter(p)),
  demos: [{ props: demoFollowUp }],
});
