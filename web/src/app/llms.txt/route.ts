import { APP_TRIAL, LIMITS } from "contract";
import { brand } from "@/lib/brand";
import { guides } from "@/lib/guides";
import { docPages } from "@/lib/docs/nav";
import { dataPolicy } from "@/lib/policy";
import { WEB_APP_ON_SALE, apiPlans, appPlans, price, usd } from "@/lib/plans";
import { guideUrlPath } from "@/lib/writingGuide";
import { absoluteUrl } from "@/lib/seo";
import { agentQuickGuide } from "@/lib/agent-reference";

/** /llms.txt (llmstxt.org): a plain-Markdown map of the public site for AI answer engines. */
export const dynamic = "force-static";

const KEY_DOCS = ["/docs", "/docs/quickstart", "/docs/credits-and-pricing", "/docs/concepts/voices", "/docs/concepts/fidelity",
  "/docs/concepts/detection-signals", "/docs/api", "/docs/security"];

const link = (title: string, path: string, note: string) => `- [${title}](${absoluteUrl(path)}): ${note}`;

export function GET() {
  const from = usd(Math.min(...apiPlans.map((p) => p.monthly)), false);
  const appFrom = usd(Math.min(...appPlans.map((p) => p.monthly)));
  const appFromAnnual = usd(Math.min(...appPlans.map((p) => price(p, "annual"))));
  const docs = KEY_DOCS.map((h) => docPages.find((d) => d.href === h)).filter((d) => d !== undefined);

  const body = [
    `# ${brand.name}`,
    "",
    `> ${brand.tagline}`,
    "",
    `${brand.name} is for people and teams that publish under a real name. ${WEB_APP_ON_SALE ? `It sells a web app (paste a draft, rewrite it toward your voice with the facts checked, see the AI-detector scores before and after, copy it out), with plans from ${appFrom}/month or ${appFromAnnual}/month billed yearly, and two APIs for pipelines and products. ` : "It sells two APIs. "}The Rewrite API moves AI-generated drafts toward a writer's own measured habits and phrases (learned from ${LIMITS.voice_min_samples} to ${LIMITS.voice_max_samples} samples, at least ${LIMITS.voice_min_words.toLocaleString("en-US")} words; vary the topics rather than adding more of the same) and checks the facts: numbers, units, dates and links in code, names, quotes and claims with a model review. With strict fidelity (the default) a changed fact fails the job instead of shipping, and nothing is billed. The Detect API scores AI-likelihood with three open-source detectors, document and sentence by sentence, names the writing patterns it recognises with a plain reason for each, can add a score calibrated to a known writer's baseline, and treats scores as signals, not verdicts. It doesn't promise any detector result. English only. ${WEB_APP_ON_SALE ? "Web app and API plans" : "API plans"} are paid by the word${WEB_APP_ON_SALE ? `; API plans from ${from}/month` : `, from ${from}/month`}; no free plan; every new account gets one free rewrite of up to ${APP_TRIAL.words} words in the web app (Google or Microsoft sign-in). ${dataPolicy.api} ${dataPolicy.training}`,
    "",
    ...agentQuickGuide(),
    link("Full API reference for agents", "/llms-full.txt", "Every endpoint, request field and response field with its meaning, generated from the API's schemas."),
    "",
    "## Guides",
    "",
    link("AI writing guide", "/guides/writing-guide", "Instructions to give your AI so its drafts need less rewriting: how detectors read structure, wording and format."),
    link("AI writing guide (Markdown)", guideUrlPath, "The same guide as plain Markdown, ready to hand to an AI assistant."),
    link("Research", "/guides/research", "Cited findings on AI writing and AI detectors, and how we benchmark."),
    ...guides.map((g) => link(g.title, `/guides/${g.slug}`, g.description)),
    "",
    "## Product",
    "",
    link("Pricing", "/pricing", `${WEB_APP_ON_SALE ? "Web app and API plans" : "API plans"}, how words are counted, annual billing and what happens at your limit.`),
    ...(WEB_APP_ON_SALE ? [link("Web app plans", "/pricing#app", `Four web app plans from ${appFrom}/month, for pasting drafts in and copying them out.`)] : []),
    link("Product", "/product", "Rewrite: voice-matched rewrites with fact checks. Detect: sentence-level AI-detector scores with named signals."),
    link("Detect", "/product#detect", "Sentence-level AI-likelihood with named signals and calibration to a writer."),
    link("Developers", "/developers", "What the Rewrite and Detect APIs do, use cases, integrations and FAQ."),
    "",
    "## Docs",
    "",
    ...docs.map((d) => link(d.href === "/docs/api" ? "API reference" : d.title, d.href, d.description)),
    "",
    "## Policies",
    "",
    link("What happens to your text", "/legal/data", `Inputs are deleted when processing finishes; results are deleted once delivered or after ${dataPolicy.jobResultTtlMinutes} minutes. Never sold or used for training.`),
    link("Privacy", "/legal/privacy", "What we collect, the kinds of service providers that process it, how long we keep it and your choices."),
    link("Terms", "/legal/terms", "Terms of service, including automated-access rules for the API."),
    link("Acceptable use", "/legal/acceptable-use", "Who may use the product and what it may not be used for."),
    link("Refunds", "/legal/refunds", "Payments are final except where the law requires otherwise."),
    link("Cookies", "/legal/cookies", "Consent-based analytics and ad measurement on marketing pages only."),
    "",
    "## Optional",
    "",
    link("Sitemap", "/sitemap.xml", "Every public page."),
    link("Status", "/status", "Launch status and service health."),
    link("About", "/about", `Who builds ${brand.name} and why.`),
    link("Contact", "/about#contact", "Support, billing and sales contacts."),
    "",
  ].join("\n");

  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
