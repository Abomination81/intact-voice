import { brand } from "@/lib/brand";
import { defineEmail } from "../components/define";
import { Layout } from "../components/Layout";
import { textEmail } from "../components/text";
import { Actions, H1, P } from "../components/ui";
import { demoFollowUp, followUpFooter, fromPrice, monthsFree, plansUrl, type FollowUpProps } from "./followup";

export type LastNoteProps = FollowUpProps;

const subject = () => `One last note from ${brand.name}`;
const preheader = () => "The last email in this series. Reply if you'd like to talk to a person.";
const title = "One last note.";
const body = `This is the last email in this series. If ${brand.name} isn't for you right now, that's fine.`;
const offer = `If it is: plans start at ${fromPrice} a month, and paying yearly gets you ${monthsFree} months free. Cancel anytime.`;
const reply = "Questions, or something didn't work the way you expected? Reply to this email. It reaches a person.";

function LastNote(p: LastNoteProps) {
  return (
    <Layout title={subject()} preheader={preheader()} footer={followUpFooter(p)}>
      <H1>{title}</H1>
      <P>{body}</P>
      <P>{offer}</P>
      <P>{reply}</P>
      <Actions primary={{ href: plansUrl, label: "See plans" }} mt={16} mb={0} />
    </Layout>
  );
}

export default defineEmail<LastNoteProps>({
  id: "last",
  name: "Last note",
  category: "Free try",
  trigger: "T6. Ten days after sign-up (at least 20 hours after the previous email), no plan. Marketing consent. Ends the sequence.",
  subject,
  preheader,
  Component: LastNote,
  text: (p) => textEmail([title, body, offer, reply, `See plans: ${plansUrl}`], followUpFooter(p)),
  demos: [{ props: demoFollowUp }],
});
