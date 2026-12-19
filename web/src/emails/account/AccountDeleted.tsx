import { brand } from "@/lib/brand";
import { dataPolicy } from "@/lib/policy";
import { defineEmail, hi, type BaseProps } from "../components/define";
import { demoUser } from "../components/demo";
import { Layout, type FooterOptions } from "../components/Layout";
import { list, textEmail } from "../components/text";
import { B, Bullets, Callout, H1, H2, P } from "../components/ui";

export type AccountDeletedProps = BaseProps & {
  deletedOn: string;
  /** Which subscriptions were cancelled. */
  products: ("app" | "api")[];
};

const footer = (p: AccountDeletedProps): FooterOptions => ({ email: p.email, kind: "final" });
const subject = () => `Your ${brand.name} account has been deleted`;
const preheader = () => "Subscriptions cancelled, keys revoked, profile deleted. Our payment processor keeps billing records because tax law requires it.";

const deleted = (p: AccountDeletedProps) => [
  "Your profile: name, email, company and sign-in methods",
  "Voice profiles (style measurements and any short excerpts they held)",
  ...(p.products.includes("api") ? ["API keys (revoked immediately) and webhook endpoints"] : []),
  "Usage counts and notification settings",
];
const kept = [
  "Invoices and payment records, held by our payment processor for as long as tax and accounting law requires. We never had your full card number.",
];
/** Matches src/lib/policy.ts: inputs are deleted after processing, results on delivery or after the TTL. */
const textNote = `There was none left to delete: the text you sent was deleted when each job finished, and results were deleted once delivered or after ${dataPolicy.jobResultTtlMinutes} minutes. ${dataPolicy.training}`;
const subs = (p: AccountDeletedProps) =>
  p.products.length > 1 ? "Your web app and API subscriptions were cancelled" : p.products[0] === "api" ? "Your API subscription was cancelled" : "Your subscription was cancelled";

function AccountDeleted(p: AccountDeletedProps) {
  return (
    <Layout title={subject()} preheader={preheader()} label="Account" footer={footer(p)}>
      <H1>Your account is deleted</H1>
      <P>
        {hi(p)} as you asked, we deleted the {brand.name} account for <B>{p.email}</B> on {p.deletedOn}. {subs(p)}, and you won&apos;t be charged again.
      </P>
      <H2 mt={24}>What we deleted</H2>
      <Bullets items={deleted(p)} mb={4} />
      <P size={14} muted>Removed from our live systems now. Copies in database backups expire with those backups.</P>
      <H2 mt={20}>What&apos;s kept, and why</H2>
      <Bullets items={kept} />
      <Callout title="Your text">{textNote}</Callout>
      <P size={13} muted mb={0}>
        All payments are final, so the unused part of your billing period isn&apos;t refunded. Deleted by mistake? We can&apos;t restore an account, but you&apos;re welcome to start a new one any time.
      </P>
    </Layout>
  );
}

export default defineEmail<AccountDeletedProps>({
  id: "account-deleted",
  name: "Account deleted",
  category: "Account",
  trigger: "Not sent yet. Needs engine work: account deletion confirmed (dashboard Settings → Danger zone), sent once after Stripe subscriptions are cancelled and the Supabase user is deleted.",
  subject,
  preheader,
  Component: AccountDeleted,
  text: (p) =>
    textEmail(
      [
        "Your account is deleted",
        `${hi(p)} as you asked, we deleted the ${brand.name} account for ${p.email} on ${p.deletedOn}. ${subs(p)}, and you won't be charged again.`,
        `What we deleted\n${list(deleted(p))}\nRemoved from our live systems now. Copies in database backups expire with those backups.`,
        `What's kept, and why\n${list(kept)}`,
        `Your text: ${textNote}`,
        "All payments are final, so the unused part of your billing period isn't refunded. Deleted by mistake? We can't restore an account, but you're welcome to start a new one any time.",
      ],
      footer(p),
    ),
  demos: [{ props: { ...demoUser, deletedOn: "Oct 4, 2026", products: ["api"] } }],
});
