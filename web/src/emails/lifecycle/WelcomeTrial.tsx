import { brand } from "@/lib/brand";
import { defineEmail } from "../components/define";
import { Layout } from "../components/Layout";
import { textEmail } from "../components/text";
import { routes, url } from "../components/theme";
import { Actions, H1, P } from "../components/ui";
import { DATA_LINE, demoFollowUp, editorUrl, followUpFooter, fromPrice, plansUrl, TRIAL_WORDS, type FollowUpProps, type TrialStatus } from "./followup";

/** T1. trialStatus decides the wording: the free try is ready, needs Google/Microsoft sign-in, or isn't available. */
export type WelcomeTrialProps = FollowUpProps & { trialStatus: TrialStatus };

type Variant = "ready" | "oauth" | "plain";
const variant = (s: TrialStatus): Variant => (s === "available" ? "ready" : s === "needs_oauth" ? "oauth" : "plain");

const subject = (p: WelcomeTrialProps) => (variant(p.trialStatus) === "ready" ? `Your first ${TRIAL_WORDS} words are free` : `Welcome to ${brand.name}`);
const preheader = (p: WelcomeTrialProps) => ({
  ready: "Paste one draft into the editor. It comes back reading like you, with every fact checked.",
  oauth: `Sign in with Google or Microsoft to rewrite your first ${TRIAL_WORDS} words free.`,
  plain: `Paste a draft, get it back reading like you. Plans from ${fromPrice} a month.`,
}[variant(p.trialStatus)]);

const copy = (p: WelcomeTrialProps) => {
  const hi = p.firstName ? `, ${p.firstName}` : "";
  switch (variant(p.trialStatus)) {
    case "ready":
      return {
        title: `Your first ${TRIAL_WORDS} words are free.`,
        body: `Paste a draft of up to ${TRIAL_WORDS} words into the editor. You get it back reading like a person wrote it, with every number, name, date and link checked against your original, and the AI-detector score before and after.`,
        note: "One free rewrite per account. No card needed.",
        action: { href: editorUrl, label: "Open the editor" },
      };
    case "oauth":
      return {
        title: `Welcome to ${brand.name}${hi}.`,
        body: `Your free try (one rewrite of up to ${TRIAL_WORDS} words) needs Google or Microsoft sign-in. Sign in with either one, using this email address, and it's yours.`,
        note: `Or choose a plan: from ${fromPrice} a month.`,
        action: { href: url(routes.signInToApp), label: "Sign in" },
      };
    default:
      return {
        title: `Welcome to ${brand.name}${hi}.`,
        body: "Paste a draft into the editor and get it back reading like a person wrote it, with every number, name, date and link checked against your original.",
        note: `Plans start at ${fromPrice} a month.`,
        action: { href: plansUrl, label: "See plans" },
      };
  }
};

function WelcomeTrial(p: WelcomeTrialProps) {
  const c = copy(p);
  return (
    <Layout title={subject(p)} preheader={preheader(p)} label="Welcome" footer={followUpFooter(p)}>
      <H1>{c.title}</H1>
      <P>{c.body}</P>
      <P muted size={14}>{c.note}</P>
      <Actions primary={c.action} mt={20} />
      <P muted size={13} mt={20} mb={0}>{DATA_LINE}</P>
    </Layout>
  );
}

export default defineEmail<WelcomeTrialProps>({
  id: "welcome-trial",
  name: "Welcome (free try)",
  category: "Free try",
  trigger: "T1. First sign-in of a new account (/auth/callback → /api/lifecycle/start), sent at once. Transactional: goes to everyone, consent or not.",
  subject,
  preheader,
  Component: WelcomeTrial,
  text: (p) => {
    const c = copy(p);
    return textEmail([c.title, c.body, c.note, `${c.action.label}: ${c.action.href}`, DATA_LINE], followUpFooter(p));
  },
  demos: [
    { key: "ready", label: "Free try ready", props: { ...demoFollowUp, trialStatus: "available" } },
    { key: "oauth", label: "Email-link sign-in", props: { ...demoFollowUp, trialStatus: "needs_oauth" } },
    { key: "none", label: "No free try", props: { ...demoFollowUp, trialStatus: "email_used" } },
  ],
});
