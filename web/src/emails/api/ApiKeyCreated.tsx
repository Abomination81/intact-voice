import { brand } from "@/lib/brand";
import { defineEmail, hi, type BaseProps } from "../components/define";
import { demoDevice, demoUser } from "../components/demo";
import { maskKey } from "../components/format";
import { Layout, type FooterOptions } from "../components/Layout";
import { rows, textEmail } from "../components/text";
import { routes, url } from "../components/theme";
import { Actions, Callout, H1, Mono, P, Rows } from "../components/ui";

export type ApiKeyCreatedProps = BaseProps & {
  keyName: string;
  /** "sk_live_" or "sk_test_". */
  prefix: string;
  /** Last 4 characters only. Never pass the full key to an email. */
  last4: string;
  org: string;
  createdBy: string;
  createdAt: string;
  from: string;
};

const footer = (p: ApiKeyCreatedProps): FooterOptions => ({ email: p.email, kind: "security", product: "api" });
const env = (p: ApiKeyCreatedProps) => (p.prefix.includes("test") ? "Test" : "Live");
const subject = (p: ApiKeyCreatedProps) => `New ${brand.name} API key created: ${p.keyName}`;
const preheader = (p: ApiKeyCreatedProps) => `Created by ${p.createdBy} on ${p.createdAt.replace(/ at .*/, "")}. If you don't recognize it, revoke it now.`;
const details = (p: ApiKeyCreatedProps): [string, string][] => [
  ["Name", p.keyName],
  ["Key", maskKey(p.prefix, p.last4)],
  ["Mode", env(p)],
  ["Organization", p.org],
  ["Created by", p.createdBy],
  ["When", p.createdAt],
  ["From", p.from],
];

function ApiKeyCreated(p: ApiKeyCreatedProps) {
  return (
    <Layout title={subject(p)} preheader={preheader(p)} label="API security" footer={footer(p)}>
      <H1>A new API key was created</H1>
      <P>{hi(p)} someone on {p.org} just created a {env(p).toLowerCase()} API key. Here are the details.</P>
      <Rows rows={details(p).map(([k, v]) => [k, k === "Key" ? <Mono key={k}>{v}</Mono> : v])} />
      <P size={14} muted>We never send keys by email. The full key was shown once, when it was created. We store only a hash of it, with a short visible prefix and the last four characters so you can recognise it.</P>
      <Callout title="Don't recognize this key?" tone="orange">
        Revoke it in the dashboard. It stops working immediately, and requests made with it return 401.
      </Callout>
      <Actions primary={{ href: url(routes.apiKeys), label: "Review API keys" }} mt={4} />
    </Layout>
  );
}

export default defineEmail<ApiKeyCreatedProps>({
  id: "api-key-created",
  name: "API key created",
  category: "API",
  trigger: "POST /dashboard/keys succeeds (key created). Sent to the organization's owners and admins.",
  subject,
  preheader,
  Component: ApiKeyCreated,
  text: (p) =>
    textEmail(
      [
        "A new API key was created",
        `${hi(p)} someone on ${p.org} just created a ${env(p).toLowerCase()} API key.`,
        rows(details(p)),
        "We never send keys by email. The full key was shown once, when it was created. We store only a hash of it, with a short visible prefix and the last four characters so you can recognise it.",
        `Don't recognize this key? Revoke it in the dashboard. It stops working immediately, and requests made with it return 401:\n${url(routes.apiKeys)}`,
      ],
      footer(p),
    ),
  demos: [{ props: { ...demoUser, keyName: "Content pipeline", prefix: "sk_live_", last4: "a1F9", org: demoUser.org, createdBy: `${demoUser.name} (${demoUser.email})`, createdAt: "Oct 4, 2026 at 9:58 AM UTC", from: `${demoDevice.device}, near ${demoDevice.location}` } }],
});
