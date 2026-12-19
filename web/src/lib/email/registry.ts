/**
 * Every email the product sends (transactional, plus the free-try follow-ups), in one list. Subjects, preheaders, triggers and demo props live on each
 * template definition (src/emails/**); this file only collects them.
 */
import type { EmailDefinition } from "@/emails/components/define";
import accountDeleted from "@/emails/account/AccountDeleted";
import apiKeyCreated from "@/emails/api/ApiKeyCreated";
import webhookFailing from "@/emails/api/WebhookFailing";
import emailChanged from "@/emails/auth/EmailChanged";
import magicLink from "@/emails/auth/MagicLink";
import newSignIn from "@/emails/auth/NewSignIn";
import verifyEmail from "@/emails/auth/VerifyEmail";
import lastNote from "@/emails/lifecycle/LastNote";
import paymentFailed from "@/emails/lifecycle/PaymentFailed";
import proof from "@/emails/lifecycle/Proof";
import receipt from "@/emails/lifecycle/Receipt";
import renewalReminder from "@/emails/lifecycle/RenewalReminder";
import subscriptionCancelled from "@/emails/lifecycle/SubscriptionCancelled";
import trialDone from "@/emails/lifecycle/TrialDone";
import trialNudge from "@/emails/lifecycle/TrialNudge";
import voiceProfiles from "@/emails/lifecycle/VoiceProfiles";
import welcomeApi from "@/emails/lifecycle/WelcomeApi";
import welcomeTrial from "@/emails/lifecycle/WelcomeTrial";
import overageOn from "@/emails/usage/OverageOn";
import overageSummary from "@/emails/usage/OverageSummary";
import spendCapReached from "@/emails/usage/SpendCapReached";
import usage100 from "@/emails/usage/Usage100";
import usage80 from "@/emails/usage/Usage80";

/** Order here is the order in the preview tool and EMAILS.md. */
export const templates = {
  "verify-email": verifyEmail,
  "magic-link": magicLink,
  "new-sign-in": newSignIn,
  "email-changed": emailChanged,
  // Free try follow-up sequence (T1–T6), sent by src/lib/lifecycle; the engine schedules them (engine/src/lifecycle.ts).
  "welcome-trial": welcomeTrial,
  "trial-nudge": trialNudge,
  "trial-done": trialDone,
  voice: voiceProfiles,
  proof,
  last: lastNote,
  "welcome-api": welcomeApi,
  receipt,
  "renewal-reminder": renewalReminder,
  "payment-failed": paymentFailed,
  "subscription-cancelled": subscriptionCancelled,
  "usage-80": usage80,
  "usage-100": usage100,
  "overage-on": overageOn,
  "spend-cap-reached": spendCapReached,
  "overage-summary": overageSummary,
  "api-key-created": apiKeyCreated,
  "webhook-failing": webhookFailing,
  "account-deleted": accountDeleted,
} as const;

export type TemplateId = keyof typeof templates;
type Def<K extends TemplateId> = (typeof templates)[K];
export type TemplateProps<K extends TemplateId> = Def<K> extends EmailDefinition<infer P> ? P : never;

export const templateIds = Object.keys(templates) as TemplateId[];

export function getTemplate<K extends TemplateId>(id: K): EmailDefinition<TemplateProps<K>> {
  const t = templates[id];
  if (!t) throw new Error(`Unknown email template: ${id}`);
  return t as unknown as EmailDefinition<TemplateProps<K>>;
}

/** Templates expanded into their demo variants, for the preview tool. */
export function demoEntries() {
  return templateIds.flatMap((id) => {
    const def = templates[id] as unknown as EmailDefinition;
    return def.demos.map((d) => ({
      key: d.key ? `${id}--${d.key}` : id,
      id,
      variant: d.label ?? null,
      name: def.name,
      category: def.category,
      trigger: def.trigger,
      props: d.props,
    }));
  });
}
