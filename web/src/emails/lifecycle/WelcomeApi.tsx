import { brand } from "@/lib/brand";
import { dataPolicy } from "@/lib/policy";
import type { Billing } from "@/lib/plans";
import { defineEmail, type BaseProps } from "../components/define";
import { demoApi, demoUser } from "../components/demo";
import { getPlan, num } from "../components/format";
import { Layout, type FooterOptions } from "../components/Layout";
import { textEmail } from "../components/text";
import { routes, url } from "../components/theme";
import { A, Actions, Code, H1, Mono, P, Panel, Steps } from "../components/ui";

export type WelcomeApiProps = BaseProps & { planId: string; billing: Billing; org: string };

const footer = (p: WelcomeApiProps): FooterOptions => ({ email: p.email, kind: "onboarding", product: "api" });
const subject = () => `Welcome to the ${brand.name} API`;
const preheader = () => "Create a key, send your first rewrite, add a webhook. About ten minutes, start to finish.";

/**
 * Lines kept short so the snippet fits a phone screen; the draft line wraps (the code block uses pre-wrap).
 * The draft must be at least 20 words, the API's minimum for /rewrite.
 */
const curl = `API=${brand.apiBase}
curl -X POST $API/rewrite \\
  -H "Authorization: Bearer $API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"text": "Our support team now answers chats from 8 am to 6 pm Eastern, Monday to Friday, so customers on the west coast can reach a person after lunch."}'`;

const rateLimit = (planId: string) => getPlan(planId).kpis.find((k) => k.label === "Rate limit")?.value;
const facts = (p: WelcomeApiProps) => {
  const plan = getPlan(p.planId);
  const rl = rateLimit(p.planId);
  return `${p.org} is on ${plan.name}: ${plan.words ? `${num(plan.words)} words a month` : "custom volume"}${rl ? `, ${rl.replace("req/min", "requests a minute")}` : ""}.`;
};

function WelcomeApi(p: WelcomeApiProps) {
  return (
    <Layout title={subject()} preheader={preheader()} label="Welcome" footer={footer(p)}>
      <H1>Your API account is ready{p.firstName ? `, ${p.firstName}` : ""}.</H1>
      <P>{facts(p)} Here&apos;s the shortest path to a working integration.</P>
      <Steps
        mt={24}
        items={[
          {
            title: "Create an API key",
            body: (
              <>
                Keys live in the dashboard. We show the full key once, so put it straight into your secrets manager.{" "}
                <A href={url(routes.apiKeys)}>Create a key&nbsp;→</A>
              </>
            ),
          },
          {
            title: "Send your first rewrite",
            body: "One request. Swap in your key and any draft of 20 words or more.",
            block: <Code mt={10} mb={8}>{curl}</Code>,
            after: <>You get a job back right away (<Mono>202</Mono>). Fetch the result from the job, or let the webhook in step 3 deliver it.</>,
          },
          {
            title: "Add a webhook",
            body: (
              <>
                Give us an HTTPS endpoint and we&apos;ll post each finished job to it, signed so you can verify it came from us.{" "}
                <A href={url(routes.webhooks)}>Add a webhook&nbsp;→</A>
              </>
            ),
          },
        ]}
      />
      <Actions primary={{ href: url(routes.apiDashboard), label: "Open the dashboard" }} secondary={{ href: url(routes.quickstart), label: "Read the quickstart" }} mt={28} />
      <Panel tone="mist" mt={24} mb={0}>
        <P size={14} mb={0}>
          <strong style={{ fontWeight: 600 }}>About your text:</strong> {dataPolicy.api} We keep usage counts for billing, never the text. A voice profile keeps a few short example sentences from its samples until you delete it.
        </P>
      </Panel>
    </Layout>
  );
}

export default defineEmail<WelcomeApiProps>({
  id: "welcome-api",
  name: "Welcome (API)",
  category: "Lifecycle",
  trigger: "First successful API subscription: Stripe checkout.session.completed (mode=subscription) for an API plan.",
  subject,
  preheader,
  Component: WelcomeApi,
  text: (p) =>
    textEmail(
      [
        `Your API account is ready${p.firstName ? `, ${p.firstName}` : ""}.`,
        `${facts(p)} Here's the shortest path to a working integration.`,
        `1. Create an API key\n   Keys live in the dashboard. We show the full key once, so put it straight into your secrets manager.\n   ${url(routes.apiKeys)}`,
        `2. Send your first rewrite\n   One request. Swap in your key and any draft of 20 words or more.\n\n${curl}\n\n   You get a job back right away (202). Fetch the result from the job, or let the webhook in step 3 deliver it.`,
        `3. Add a webhook\n   Give us an HTTPS endpoint and we'll post each finished job to it, signed so you can verify it came from us.\n   ${url(routes.webhooks)}`,
        `Dashboard: ${url(routes.apiDashboard)}\nQuickstart: ${url(routes.quickstart)}`,
        `About your text: ${dataPolicy.api} We keep usage counts for billing, never the text. A voice profile keeps a few short example sentences from its samples until you delete it.`,
      ],
      footer(p),
    ),
  demos: [{ props: { ...demoUser, planId: demoApi.planId, billing: demoApi.billing, org: demoUser.org } }],
});
