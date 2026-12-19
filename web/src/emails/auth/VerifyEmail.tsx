import { brand } from "@/lib/brand";
import { defineEmail, hi, type BaseProps } from "../components/define";
import { demoUser } from "../components/demo";
import { Layout, type FooterOptions } from "../components/Layout";
import { textEmail } from "../components/text";
import { Actions, H1, LinkFallback, OneTimeCode, P } from "../components/ui";

/**
 * Sign-up confirmation: what Supabase sends the first time an address asks for an email sign-in link (a new account
 * from signInWithOtp on /signup). Sent by Supabase Auth (custom SMTP through Resend), so the live copy is the
 * HTML exported at /dev/emails/supabase/verify-email with Supabase's {{ .ConfirmationURL }} in place of
 * `verifyUrl`. The site confirms by link; `code` ({{ .Token }}) is only shown if a code-entry screen is added.
 */
export type VerifyEmailProps = BaseProps & { verifyUrl: string; expiresMinutes: number; code?: string };

const footer = (p: VerifyEmailProps): FooterOptions => ({ email: p.email, kind: "security" });
const subject = () => `Confirm your ${brand.name} email`;
const preheader = (p: VerifyEmailProps) => `One click finishes setting up your account. The link expires in ${p.expiresMinutes} minutes.`;
const spaced = (code: string) => (code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code);

function VerifyEmail(p: VerifyEmailProps) {
  return (
    <Layout title={subject()} preheader={preheader(p)} label="Confirm email" footer={footer(p)}>
      <H1>Confirm your email</H1>
      <P>{hi(p)} confirm this address to finish setting up your {brand.name} account. The button also signs you in. The link works once and expires in {p.expiresMinutes} minutes.</P>
      <Actions primary={{ href: p.verifyUrl, label: "Confirm and sign in" }} mt={20} />
      {p.code && (
        <>
          <P mt={24} mb={0}>Or enter this code:</P>
          <OneTimeCode code={spaced(p.code)} />
        </>
      )}
      <LinkFallback href={p.verifyUrl} />
      <P size={14} muted mt={24} mb={0}>
        Didn&apos;t sign up? You can ignore this email. The account can&apos;t be used without the link.
      </P>
    </Layout>
  );
}

export default defineEmail<VerifyEmailProps>({
  id: "verify-email",
  name: "Verify email",
  category: "Auth",
  trigger: "Supabase Auth \"Confirm signup\" email: the first sign-in link for a new address (signInWithOtp on /signup in AuthForm). Paste the export from /dev/emails/supabase/verify-email into Supabase; see EMAILS.md.",
  subject,
  preheader,
  Component: VerifyEmail,
  text: (p) =>
    textEmail(
      [
        "Confirm your email",
        `${hi(p)} confirm this address to finish setting up your ${brand.name} account. The link also signs you in. It works once and expires in ${p.expiresMinutes} minutes:`,
        p.verifyUrl,
        p.code && `Or enter this code: ${spaced(p.code)}`,
        "Didn't sign up? You can ignore this email. The account can't be used without the link.",
      ],
      footer(p),
    ),
  demos: [{ props: { ...demoUser, verifyUrl: `https://${brand.domain}/auth/v1/verify?token=demo-only&type=signup`, expiresMinutes: 60 } }],
});
