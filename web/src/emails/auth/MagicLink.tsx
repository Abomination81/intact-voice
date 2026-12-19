import { brand } from "@/lib/brand";
import { defineEmail, type BaseProps } from "../components/define";
import { demoDevice, demoUser } from "../components/demo";
import { Layout, type FooterOptions } from "../components/Layout";
import { textEmail } from "../components/text";
import { Actions, B, H1, LinkFallback, P } from "../components/ui";

export type MagicLinkProps = BaseProps & { signInUrl: string; expiresMinutes: number; device?: string; location?: string };

const footer = (p: MagicLinkProps): FooterOptions => ({ email: p.email, kind: "security" });
const subject = () => `Your ${brand.name} sign-in link`;
const preheader = (p: MagicLinkProps) => `It works once and expires in ${p.expiresMinutes} minutes.`;
const from = (p: MagicLinkProps) => (p.device ? `${p.device}${p.location ? `, near ${p.location}` : ""}` : null);

function MagicLink(p: MagicLinkProps) {
  const req = from(p);
  return (
    <Layout title={subject()} preheader={preheader(p)} label="Sign in" footer={footer(p)}>
      <H1>Sign in to {brand.name}</H1>
      <P>
        Use the button below to sign in as <B>{p.email}</B>. The link works once and expires in {p.expiresMinutes} minutes. Open it in the browser where you asked for it.
      </P>
      <Actions primary={{ href: p.signInUrl, label: `Sign in to ${brand.name}` }} mt={20} />
      <LinkFallback href={p.signInUrl} />
      <P size={14} muted mt={24} mb={0}>
        {req ? <>Requested from {req}. </> : null}
        Didn&apos;t ask for this? You can ignore it. No one can sign in without the link.
      </P>
    </Layout>
  );
}

export default defineEmail<MagicLinkProps>({
  id: "magic-link",
  name: "Magic sign-in link",
  category: "Auth",
  trigger: "Supabase Auth \"Magic Link\" email (signInWithOtp from \"Email me a sign-in link\" on /login and /signup). The main sign-in email: there are no passwords. Paste the export from /dev/emails/supabase/magic-link; see EMAILS.md.",
  subject,
  preheader,
  Component: MagicLink,
  text: (p) =>
    textEmail(
      [
        `Sign in to ${brand.name}`,
        `Use this link to sign in as ${p.email}. It works once and expires in ${p.expiresMinutes} minutes. Open it in the browser where you asked for it:`,
        p.signInUrl,
        `${from(p) ? `Requested from ${from(p)}. ` : ""}Didn't ask for this? You can ignore it. No one can sign in without the link.`,
      ],
      footer(p),
    ),
  demos: [{ props: { ...demoUser, signInUrl: `https://${brand.domain}/auth/v1/verify?token=demo-only&type=magiclink`, expiresMinutes: 60, device: demoDevice.device, location: demoDevice.location } }],
});
