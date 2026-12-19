import { brand } from "@/lib/brand";
import { defineEmail, hi, type BaseProps } from "../components/define";
import { demoDevice, demoUser } from "../components/demo";
import { Layout, type FooterOptions } from "../components/Layout";
import { rows, textEmail } from "../components/text";
import { A, Callout, H1, P, Rows } from "../components/ui";

/**
 * Sent to the OLD address (`email`) after the change, so a hijacked account is noticed.
 * Supabase Auth's "Email address changed" security notification: export with email = {{ .OldEmail }}
 * and newEmail = {{ .Email }} (/dev/emails/supabase/email-changed). `time` and `device` are optional
 * because Supabase doesn't provide them.
 */
export type EmailChangedProps = BaseProps & {
  newEmail: string;
  time?: string;
  device?: string;
};

const footer = (p: EmailChangedProps): FooterOptions => ({ email: p.email, kind: "security" });
const subject = () => `Your ${brand.name} sign-in email was changed`;
const preheader = (p: EmailChangedProps) => `It's now ${p.newEmail}. If you didn't do this, contact us right away.`;
const details = (p: EmailChangedProps): [string, string][] => [
  ["Old address", p.email],
  ["New address", p.newEmail],
  ...(p.time ? ([["When", p.time]] as [string, string][]) : []),
  ...(p.device ? ([["From", p.device]] as [string, string][]) : []),
];
const help = `Write to ${brand.supportEmail} from this address right away. We'll lock the account, sign out every session and help you get it back.`;

function EmailChanged(p: EmailChangedProps) {
  return (
    <Layout title={subject()} preheader={preheader(p)} label="Security" footer={footer(p)}>
      <H1>Your sign-in email changed</H1>
      <P>{hi(p)} the email address on your {brand.name} account was just changed. From now on, sign-in links and account emails from us go to the new address. Payment receipts, if turned on, come from our payment processor and go to the email in your billing details.</P>
      <Rows rows={details(p)} />
      <P>If you made this change, you&apos;re all set. This is the last email we&apos;ll send to this address.</P>
      <Callout title="Didn't change it?" tone="orange">
        Write to <A href={`mailto:${brand.supportEmail}?subject=${encodeURIComponent("I didn't change my sign-in email")}`}>{brand.supportEmail}</A> from this address right away. We&apos;ll lock the account, sign out every session and help you get it back.
      </Callout>
    </Layout>
  );
}

export default defineEmail<EmailChangedProps>({
  id: "email-changed",
  name: "Email address changed",
  category: "Auth",
  trigger: "Supabase Auth security notification \"Email address changed\" (enable it under Authentication → Emails). Paste the export from /dev/emails/supabase/email-changed.",
  subject,
  preheader,
  Component: EmailChanged,
  text: (p) =>
    textEmail(
      [
        "Your sign-in email changed",
        `${hi(p)} the email address on your ${brand.name} account was just changed. From now on, sign-in links and account emails from us go to the new address. Payment receipts, if turned on, come from our payment processor and go to the email in your billing details.`,
        rows(details(p)),
        "If you made this change, you're all set. This is the last email we'll send to this address.",
        `Didn't change it? ${help}`,
      ],
      footer(p),
    ),
  demos: [{ props: { ...demoUser, newEmail: "demo.user@acme.example", time: "Oct 4, 2026 at 9:41 AM UTC", device: demoDevice.device } }],
});
