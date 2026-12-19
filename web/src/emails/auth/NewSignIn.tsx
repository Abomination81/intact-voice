import { brand } from "@/lib/brand";
import { defineEmail, hi, type BaseProps } from "../components/define";
import { demoDevice, demoUser } from "../components/demo";
import { Layout, type FooterOptions } from "../components/Layout";
import { rows, textEmail } from "../components/text";
import { Actions, Callout, H1, P, Rows } from "../components/ui";

export type NewSignInProps = BaseProps & {
  /** Already formatted, with time zone, e.g. "Oct 4, 2026 at 9:41 AM UTC". */
  time: string;
  device: string;
  /** Approximate, from the IP address. */
  location: string;
  ip: string;
  method: string;
};

const support = `mailto:${brand.supportEmail}?subject=${encodeURIComponent("Sign-in I don't recognise")}`;
const footer = (p: NewSignInProps): FooterOptions => ({ email: p.email, kind: "security" });
const subject = () => `New sign-in to your ${brand.name} account`;
const preheader = (p: NewSignInProps) => `${p.device}, near ${p.location}. If this was you, there's nothing to do.`;
const details = (p: NewSignInProps): [string, string][] => [
  ["When", p.time],
  ["Device", p.device],
  ["Near", p.location],
  ["IP address", p.ip],
  ["Signed in with", p.method],
];

function NewSignIn(p: NewSignInProps) {
  return (
    <Layout title={subject()} preheader={preheader(p)} label="Security" footer={footer(p)}>
      <H1>New sign-in to your account</H1>
      <P>{hi(p)} your {brand.name} account was just signed in to from a device we haven&apos;t seen before.</P>
      <Rows rows={details(p)} />
      <P>If this was you, there&apos;s nothing to do.</P>
      <Callout title="Wasn't you?" tone="orange">
        Write to {brand.supportEmail} straight away so we can sign out every session, and secure the email, Google or Microsoft account you sign in with.
      </Callout>
      <Actions primary={{ href: support, label: "Email support" }} mt={4} />
      <P size={13} muted mt={20} mb={0}>Location is estimated from the IP address and can be off by a city or more.</P>
    </Layout>
  );
}

export default defineEmail<NewSignInProps>({
  id: "new-sign-in",
  name: "New sign-in alert",
  category: "Auth",
  trigger: "Not sent yet. Needs engine work: a sign-in from an unrecognized device (Supabase Auth hook or auth-log check) calling sendEmail(\"new-sign-in\").",
  subject,
  preheader,
  Component: NewSignIn,
  text: (p) =>
    textEmail(
      [
        "New sign-in to your account",
        `${hi(p)} your ${brand.name} account was just signed in to from a device we haven't seen before.`,
        rows(details(p)),
        "If this was you, there's nothing to do.",
        `Wasn't you? Write to ${brand.supportEmail} straight away so we can sign out every session, and secure the email, Google or Microsoft account you sign in with.`,
        "Location is estimated from the IP address and can be off by a city or more.",
      ],
      footer(p),
    ),
  demos: [{ props: { ...demoUser, time: "Oct 4, 2026 at 9:41 AM UTC", device: demoDevice.device, location: demoDevice.location, ip: demoDevice.ip, method: "Google" } }],
});
