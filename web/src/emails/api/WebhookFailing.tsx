import { brand } from "@/lib/brand";
import { dataPolicy } from "@/lib/policy";
import { defineEmail, hi, type BaseProps } from "../components/define";
import { demoUser } from "../components/demo";
import { Layout, type FooterOptions } from "../components/Layout";
import { list, rows, textEmail } from "../components/text";
import { routes, url } from "../components/theme";
import { Actions, Bullets, Callout, Eyebrow, H1, H2, Mono, P, Rows } from "../components/ui";

export type WebhookFailingProps = BaseProps & {
  /** Host only (no path or query): paths can carry tokens. */
  endpointHost: string;
  failures: number;
  firstFailureAt: string;
  lastResponse: string;
  nextRetryAt: string;
  /** When the last scheduled retry of the oldest failing delivery runs. Endpoints are never disabled automatically. */
  retriesEndAt: string;
};

const ttl = dataPolicy.jobResultTtlMinutes;
const footer = (p: WebhookFailingProps): FooterOptions => ({ email: p.email, kind: "security", product: "api" });
const subject = (p: WebhookFailingProps) => `Webhook failing: ${p.endpointHost} (${p.failures} failed deliveries)`;
const preheader = () => `Job results not collected within ${ttl} minutes are deleted. Fix the endpoint or fetch results from the API.`;
const details = (p: WebhookFailingProps): [string, string][] => [
  ["Endpoint", `https://${p.endpointHost}/…`],
  ["Failed deliveries", String(p.failures)],
  ["First failure", p.firstFailureAt],
  ["Last response", p.lastResponse],
  ["Next retry", p.nextRetryAt],
];
const checks = [
  "It responds with a 2xx within 10 seconds. Do slow work after responding.",
  "Its TLS certificate is valid and not expired.",
  "Signature checks use your workspace's current signing secret. There is one per workspace, and it changes if you rotate it.",
  "No firewall, WAF or auth layer is blocking our requests.",
];

function WebhookFailing(p: WebhookFailingProps) {
  return (
    <Layout title={subject(p)} preheader={preheader()} label="API" footer={footer(p)}>
      <Eyebrow tone="orange">Deliveries failing</Eyebrow>
      <H1>Your webhook endpoint is failing</H1>
      <P>
        {hi(p)} since {p.firstFailureAt} we haven&apos;t been able to deliver job results to <Mono>{p.endpointHost}</Mono>. {p.failures} deliveries have failed so far.
      </P>
      <Rows rows={details(p)} />
      <Callout title={`Results are deleted after ${ttl} minutes`} tone="orange">
        We don&apos;t keep your text, so each finished job&apos;s result is held, encrypted at rest by our database host, for up to {ttl} minutes and then deleted, delivered or not. Fetch anything urgent now with <Mono>GET /v1/jobs/&#123;id&#125;</Mono>. Jobs older than {ttl} minutes need to be run again.
      </Callout>
      <H2 mt={8}>Things to check</H2>
      <Bullets items={checks} />
      <P>
        Each delivery is retried after 30 seconds, then 1, 2, 5, 10 and 20 minutes, about 38 minutes in total, and is then marked failed. The last retry
        for these deliveries is at {p.retriesEndAt}. We never disable your endpoint automatically, so new deliveries keep coming once it works again.
      </P>
      <Actions primary={{ href: url(routes.webhooks), label: "Open webhook settings" }} secondary={{ href: url(routes.webhookGuide), label: "Webhook guide" }} mt={8} />
    </Layout>
  );
}

export default defineEmail<WebhookFailingProps>({
  id: "webhook-failing",
  name: "Webhook endpoint failing",
  category: "API",
  trigger: `Webhook delivery worker: 10 consecutive failed deliveries to one endpoint, or any failure older than 30 minutes (so there's still time to fetch results before the ${ttl}-minute deletion). At most once every 6 hours per endpoint.`,
  subject,
  preheader,
  Component: WebhookFailing,
  text: (p) =>
    textEmail(
      [
        "Your webhook endpoint is failing",
        `${hi(p)} since ${p.firstFailureAt} we haven't been able to deliver job results to ${p.endpointHost}. ${p.failures} deliveries have failed so far.`,
        rows(details(p)),
        `Results are deleted after ${ttl} minutes. We don't keep your text, so each finished job's result is held, encrypted at rest by our database host, for up to ${ttl} minutes and then deleted, delivered or not. Fetch anything urgent now with GET ${brand.apiBase}/jobs/{id}. Jobs older than ${ttl} minutes need to be run again.`,
        `Things to check\n${list(checks)}`,
        `Each delivery is retried after 30 seconds, then 1, 2, 5, 10 and 20 minutes, about 38 minutes in total, and is then marked failed. The last retry for these deliveries is at ${p.retriesEndAt}. We never disable your endpoint automatically, so new deliveries keep coming once it works again.`,
        `Webhook settings: ${url(routes.webhooks)}\nWebhook guide: ${url(routes.webhookGuide)}`,
      ],
      footer(p),
    ),
  demos: [{ props: { ...demoUser, endpointHost: "hooks.acme.example", failures: 18, firstFailureAt: "8:02 AM UTC today", lastResponse: "HTTP 503 Service Unavailable", nextRetryAt: "Oct 4, 2026 at 8:31 AM UTC", retriesEndAt: "Oct 4, 2026 at 9:04 AM UTC" } }],
});
