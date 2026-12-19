import { LIMITS } from "contract";
import { appPlans } from "@/lib/plans";
import { defineEmail } from "../components/define";
import { Layout } from "../components/Layout";
import { textEmail } from "../components/text";
import { Actions, H1, P } from "../components/ui";
import { demoFollowUp, followUpFooter, plansUrl, voiceCount, type FollowUpProps } from "./followup";

export type VoiceProfilesProps = FollowUpProps;

const subject = () => "Make it sound like you";
const preheader = () => `A voice profile learns how you write from up to ${LIMITS.voice_max_samples} samples.`;
const title = "Make it sound like you.";
const body = "Without a voice profile, a rewrite keeps your draft's habits. With one, it writes the way you do: your sentence lengths, your punctuation, how you open and how you close.";
const how = `Add ${LIMITS.voice_min_samples} to ${LIMITS.voice_max_samples} things you've written, ${LIMITS.voice_min_words.toLocaleString("en-US")} words or more in total. The samples are deleted once the profile is built.`;
const counts = appPlans.map((p) => (/^\d+$/.test(voiceCount(p)) ? `${p.name} ${voiceCount(p)}` : `${p.name} as many as you like`));
const perPlan = `Every plan includes voice profiles: ${counts.slice(0, -1).join(", ")} and ${counts.at(-1)}.`;

function VoiceProfiles(p: VoiceProfilesProps) {
  return (
    <Layout title={subject()} preheader={preheader()} footer={followUpFooter(p)}>
      <H1>{title}</H1>
      <P>{body}</P>
      <P>{how}</P>
      <P muted size={14}>{perPlan}</P>
      <Actions primary={{ href: plansUrl, label: "Choose a plan" }} mt={16} mb={0} />
    </Layout>
  );
}

export default defineEmail<VoiceProfilesProps>({
  id: "voice",
  name: "Voice profiles",
  category: "Free try",
  trigger: "T4. Three days after sign-up (at least 20 hours after the previous email, 48 after the free-try-used email), no plan. Marketing consent.",
  subject,
  preheader,
  Component: VoiceProfiles,
  text: (p) => textEmail([title, body, how, perPlan, `Choose a plan: ${plansUrl}`], followUpFooter(p)),
  demos: [{ props: demoFollowUp }],
});
