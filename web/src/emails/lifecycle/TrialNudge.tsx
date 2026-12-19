import { defineEmail } from "../components/define";
import { Layout } from "../components/Layout";
import { textEmail } from "../components/text";
import { Actions, H1, P } from "../components/ui";
import { DATA_LINE, demoFollowUp, editorUrl, followUpFooter, TRIAL_WORDS, type FollowUpProps } from "./followup";

export type TrialNudgeProps = FollowUpProps;

const subject = () => "Two minutes, one draft";
const preheader = () => `Your ${TRIAL_WORDS} free words are still waiting.`;
const title = "Two minutes, one draft.";
const body = `Pick something you're about to send: a LinkedIn post, a newsletter intro, an email. Paste up to ${TRIAL_WORDS} words and press Rewrite. It comes back reading like you, with every fact checked.`;

function TrialNudge(p: TrialNudgeProps) {
  return (
    <Layout title={subject()} preheader={preheader()} footer={followUpFooter(p)}>
      <H1>{title}</H1>
      <P>{body}</P>
      <Actions primary={{ href: editorUrl, label: "Paste a draft" }} mt={20} />
      <P muted size={13} mt={20} mb={0}>{DATA_LINE}</P>
    </Layout>
  );
}

export default defineEmail<TrialNudgeProps>({
  id: "trial-nudge",
  name: "Free try reminder",
  category: "Free try",
  trigger: "T2. One day after sign-up, only while the free try is unused and only with marketing consent. Skipped if it can't go out within 3 days.",
  subject,
  preheader,
  Component: TrialNudge,
  text: (p) => textEmail([title, body, `Paste a draft: ${editorUrl}`, DATA_LINE], followUpFooter(p)),
  demos: [{ props: demoFollowUp }],
});
