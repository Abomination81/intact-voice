// Generated from web/content-drafts/intactvoice-vs-naturalwrite.md by web/content-drafts/build-guides.mjs. Edit the draft, then regenerate.
import type { GuideBody } from "./types";

export const intactvoiceVsNaturalwrite: GuideBody = {
  "slug": "{{brandslug}}-vs-naturalwrite",
  "dek": "API prices, word limits, API design, refunds and data handling, taken from each company’s public pages on October 4, 2026. NaturalWrite has a refund window and a free test allowance; we’re cheaper on the API.",
  "intro": [
    {
      "kind": "p",
      "text": "We sell a product that competes with NaturalWrite, so read this with that in mind. Every NaturalWrite fact below comes from its own public pages, which we read on October 4, 2026, and links to the page it came from. Every {{brand}} fact comes from our [pricing page](/pricing) and [API docs](/docs). We make no claims here about the quality of either product’s output; try both on your own text."
    },
    {
      "kind": "p",
      "text": "Prices checked October 4, 2026, in US dollars, as shown to a US visitor. Verify on their site before you buy: NaturalWrite’s pricing call returns country-specific prices, and pages change."
    }
  ],
  "sections": [
    {
      "id": "products",
      "title": "What each company sells",
      "blocks": [
        {
          "kind": "p",
          "text": "NaturalWrite sells four web app plans and an API. So do we: a web app for pasting drafts in and copying them out, and an API for pipelines and products. This page compares the APIs and the terms around them; our web app plans are on the [pricing page](/pricing#app)."
        }
      ]
    },
    {
      "id": "api",
      "title": "API plans",
      "blocks": [
        {
          "kind": "table",
          "head": [
            "Plan",
            "Words a month",
            "{{brand}}",
            "NaturalWrite"
          ],
          "rows": [
            [
              "Basic API",
              "200,000",
              "{{api:api-basic:monthly}}/mo",
              "$99/mo"
            ],
            [
              "Pro API",
              "600,000",
              "{{api:api-pro:monthly}}/mo",
              "$199/mo"
            ],
            [
              "Ultra API",
              "1,000,000",
              "{{api:api-ultra:monthly}}/mo",
              "$399/mo"
            ],
            [
              "Annual billing",
              "",
              "{{annualFree}} ({{api:api-basic:yearly}}, {{api:api-pro:yearly}}, {{api:api-ultra:yearly}} a year)",
              "Monthly only, per its subscribe page"
            ],
            [
              "Unused words",
              "",
              "Reset monthly",
              "“No” rollover, per its API FAQ"
            ],
            [
              "Going over",
              "",
              "Opt-in overage at {{overage:api}} per 1,000 words, with a monthly cap you set; off by default",
              "One-time word packs, bought as top-ups"
            ]
          ],
          "caption": "NaturalWrite API prices from naturalwrite.com/api, Oct 4, 2026. We couldn’t see NaturalWrite’s top-up prices without signing in."
        },
        {
          "kind": "p",
          "text": "On the API our monthly price is lower at every tier, and annual billing lowers that further. Detection is billed differently: ours counts 1 word of allowance per 5 words scanned, from the same allowance as rewrites, while NaturalWrite sells detection words separately (“No subscription required”)."
        }
      ]
    },
    {
      "id": "api-design",
      "title": "How the APIs work",
      "blocks": [
        {
          "kind": "table",
          "head": [
            "",
            "{{brand}}",
            "NaturalWrite"
          ],
          "rows": [
            [
              "Endpoints",
              "Rewrite, Detect, Voices, Usage, Jobs",
              "Humanize, Detect"
            ],
            [
              "Request size",
              "20 to 25,000 words per rewrite",
              "100 to 10,000 characters per humanize call"
            ],
            [
              "Long jobs",
              "Asynchronous by default: poll the job or receive a webhook",
              "Synchronous in its published spec; the API page also mentions async jobs, which we couldn’t find in the spec"
            ],
            [
              "Rewrite strengths",
              "Light and standard; deep from Pro API",
              "Basic; Deep from Pro API; a Multilingual model"
            ],
            [
              "Voice",
              "Voice profiles built from up to 50 samples by one writer",
              "A “custom” style saved in your profile"
            ],
            [
              "Fact check",
              "Numbers, units, dates and links compared with the source in code, names and claims by a model review; under strict fidelity, the default, a changed fact fails the request (HTTP 422) and uses no words",
              "None described"
            ],
            [
              "Detection output",
              "Sentence-level scores, with a plain reason wherever a named pattern is found; can add a score calibrated to a known writer",
              "`isAI`, a 0 to 1 score, details and a confidence level"
            ],
            [
              "Rate limits",
              "Published: {{kpi:api-basic:Rate limit}}, {{kpi:api-pro:Rate limit}} and {{kpi:api-ultra:Rate limit}} by tier",
              "Not published"
            ],
            [
              "Languages",
              "English only",
              "“50+ Languages Supported” (homepage)"
            ]
          ],
          "caption": "From naturalwrite.com/api, naturalwrite.com/api/docs (OpenAPI spec) and our API reference, Oct 4, 2026."
        },
        {
          "kind": "p",
          "text": "Where NaturalWrite is ahead: it advertises more than 50 languages while we support English only, its web app includes more tools (a paraphraser, grammar checker and citation checker are listed on Basic), and its API page names ready-made integrations (WordPress, Make and several AI writing tools) and allows white-label use. Our terms require a separate reseller agreement for that."
        }
      ]
    },
    {
      "id": "terms-and-data",
      "title": "Refunds, free use and data",
      "blocks": [
        {
          "kind": "table",
          "head": [
            "",
            "{{brand}}",
            "NaturalWrite"
          ],
          "rows": [
            [
              "Try before paying",
              "One free rewrite of up to 300 words after Google or Microsoft sign-in; no card. No free plan. Free test keys return simulated responses so you can build an integration",
              "“300 words for free to test all features” (FAQ)"
            ],
            [
              "Refunds",
              "All payments final, except where the law requires otherwise",
              "FAQ: refund “within 14 days” if fewer than 500 words were used. Its terms say purchases are “non‑refundable”"
            ],
            [
              "Submitted text",
              "Deleted when processing finishes. Results are held encrypted until delivered, for at most {{ttl}} minutes, then deleted. Request logs keep metadata only. Our AI language-model provider, which runs our edits with storage off, may keep request data for up to 30 days for abuse monitoring under its own terms",
              "Its privacy policy lists “Content you submit for processing” among data collected, kept “as long as your account remains active or as necessary”"
            ],
            [
              "Training on your text",
              "We don’t train on it. Our AI language-model provider doesn’t train on API data by default",
              "Not stated on the pages we read"
            ]
          ],
          "caption": "From naturalwrite.com/faq, /terms-of-service and /privacy-policy, and our data policy, Oct 4, 2026."
        },
        {
          "kind": "p",
          "text": "NaturalWrite is more generous here on two counts: you can test it without paying, and its FAQ offers a refund window, though its own terms say the opposite, so ask before you rely on it. On data, the difference runs the other way: we delete your text after each job and publish how long anything is held, and NaturalWrite’s policy doesn’t give a retention period for it."
        }
      ]
    },
    {
      "id": "positioning",
      "title": "What each company says it’s for",
      "blocks": [
        {
          "kind": "p",
          "text": "This affects who can use each service. NaturalWrite’s plan cards list “Bypass Turnitin, GPTZero, Quillbot” on Basic and add Pangram, ZeroGPT, Originality and Copyleaks on Pro, and its pricing page invites “students, writers, and researchers”. Its FAQ adds that it “cannot guarantee” any output will bypass detection."
        },
        {
          "kind": "p",
          "text": "We don’t sell detector bypass, and our [Acceptable Use Policy](/legal/acceptable-use) rules out students, academic work and government use. Our rewrite moves a draft toward a writer’s own habits and shows you the detector signals before and after; we don’t promise any third-party result. If you need a tool for coursework, we’re not an option, by design."
        }
      ]
    },
    {
      "id": "choose",
      "title": "How to choose",
      "blocks": [
        {
          "kind": "list",
          "ordered": false,
          "items": [
            "Pick NaturalWrite if you want a free test, non-English text, or a paraphraser and grammar checker in the same subscription.",
            "Pick {{brand}} if you’re calling an API at volume, need long documents in one request, want rewrites to fail when a number or name changes, or need your text deleted after each job.",
            "Either way, test with your own drafts. Run the same three pieces through both, then compare every number, name and link in the output with your source. Our guide to [checking a rewrite](/guides/ai-rewrite-changed-my-facts) has the method."
          ]
        }
      ]
    },
    {
      "id": "limits",
      "title": "Limits of this comparison",
      "blocks": [
        {
          "kind": "list",
          "ordered": false,
          "items": [
            "Prices and features change. We’ll update this page when we notice, but check the date above and their live pages.",
            "Some NaturalWrite details (per-request limits in the web app, top-up prices, async support) appear only in its code or behind a sign-in, so we left them out or marked them.",
            "Our own figures describe our published API plans. We wrote this page, and we’ve tried to put every point where they’re ahead in plain view."
          ]
        }
      ]
    }
  ],
  "sources": [
    {
      "title": "NaturalWrite pricing",
      "url": "https://naturalwrite.com/pricing",
      "publisher": "NaturalWrite",
      "date": "read Oct 4, 2026"
    },
    {
      "title": "NaturalWrite API",
      "url": "https://naturalwrite.com/api",
      "publisher": "NaturalWrite",
      "date": "read Oct 4, 2026"
    },
    {
      "title": "NaturalWrite API reference (OpenAPI 3.0 spec)",
      "url": "https://naturalwrite.com/api/docs",
      "publisher": "NaturalWrite",
      "date": "read Oct 4, 2026"
    },
    {
      "title": "NaturalWrite FAQ",
      "url": "https://naturalwrite.com/faq",
      "publisher": "NaturalWrite",
      "date": "read Oct 4, 2026"
    },
    {
      "title": "NaturalWrite Terms of Service",
      "url": "https://naturalwrite.com/terms-of-service",
      "publisher": "NaturalWrite",
      "date": "read Oct 4, 2026",
      "note": "Sections 6 and 28"
    },
    {
      "title": "NaturalWrite Privacy Policy",
      "url": "https://naturalwrite.com/privacy-policy",
      "publisher": "NaturalWrite",
      "date": "read Oct 4, 2026",
      "note": "Section 13"
    },
    {
      "title": "{{brand}} pricing",
      "url": "/pricing",
      "publisher": "{{brand}}",
      "date": "Oct 5, 2026"
    },
    {
      "title": "What happens to your text",
      "url": "/legal/data",
      "publisher": "{{brand}}",
      "date": "Oct 5, 2026"
    },
    {
      "title": "{{brand}} API reference",
      "url": "/docs/api/rewrite",
      "publisher": "{{brand}}",
      "date": "Oct 4, 2026"
    },
    {
      "title": "{{brand}} Acceptable Use Policy",
      "url": "/legal/acceptable-use",
      "publisher": "{{brand}}",
      "date": "Oct 4, 2026"
    }
  ],
  "faq": [],
  "related": [
    "ai-rewrite-changed-my-facts",
    "how-ai-detectors-work",
    "does-google-penalize-ai-content"
  ],
  "wordCount": 1138
};
