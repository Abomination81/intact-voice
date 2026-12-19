// Generated from web/content-drafts/ai-rewrite-changed-my-facts.md by web/content-drafts/build-guides.mjs. Edit the draft, then regenerate.
import type { GuideBody } from "./types";

export const aiRewriteChangedMyFacts: GuideBody = {
  "slug": "ai-rewrite-changed-my-facts",
  "dek": "AI rewriters and “humanizers” are judged on how the text reads. Nobody scores them on whether the facts survive. In a small test of our own, a popular humanizer changed facts in all eight of its outputs, including one that turned 14 days into 14 weeks.",
  "intro": [
    {
      "kind": "p",
      "text": "A rewrite that reads better and says something different is worse than the draft you started with. Most people check a rewrite for tone. Few check it line by line against the source, and that’s where the expensive mistakes hide: a deadline, a dose, a price, a refund window."
    }
  ],
  "sections": [
    {
      "id": "our-test",
      "title": "What changed in our test",
      "blocks": [
        {
          "kind": "p",
          "text": "On October 4, 2026 we ran three short source texts through a popular commercial humanizer, in both its basic and its deep mode, and kept all eight raw outputs. The sources were synthetic process documents written for the test: an editorial brief, a studio’s appointment-change policy and a warehouse returns procedure. Each output was checked two ways: for protected strings that had to survive word for word (numbers, names, durations), and by a separate review of meaning against the source."
        },
        {
          "kind": "p",
          "text": "All eight failed. Some of the changes:"
        },
        {
          "kind": "figure",
          "id": "drift-examples"
        },
        {
          "kind": "list",
          "ordered": false,
          "items": [
            "A threshold changed unit. “Escalate after 14 days” became 14 weeks.",
            "A proposal became a deadline. A suggested end-of-day review window of 20 minutes became a rule to review each return within 20 minutes of arrival.",
            "Two different checks were merged. Comparing a carton’s item code with the authorised item code became comparing the item code with the return authorisation number.",
            "Names and counts went missing. The supplier’s name, “three photographs” and “six weeks” disappeared from one output.",
            "Options became requirements. Formats the brief offered as optional were rewritten as things the reader must do.",
            "A careful claim became a different claim. “No measured improvement is claimed” became “no guarantee of improvement”. Those say different things.",
            "Claims were invented. One output said the process “works” and suits any supply chain. The source made no such claim."
          ]
        },
        {
          "kind": "figure",
          "id": "drift-grid"
        },
        {
          "kind": "p",
          "text": "Two of the failing outputs scored above 99% “human” on the same company’s AI detector. A high score said nothing about whether the text was still true."
        }
      ]
    },
    {
      "id": "why",
      "title": "Why rewrites drift",
      "blocks": [
        {
          "kind": "p",
          "text": "A rewriting model writes the most plausible next words given its instructions, and “14 weeks” is as plausible a phrase as “14 days”. Tools sold to lower detector scores are pushed to change as much wording as they can, and numbers, units and small qualifiers get changed along with everything else. These errors also pass every check people usually run. Spelling is fine, grammar is fine, the tone is better. Only a comparison with the source catches them."
        }
      ]
    },
    {
      "id": "how-to-check",
      "title": "How to check a rewrite",
      "blocks": [
        {
          "kind": "p",
          "text": "Check each kind of fact separately. Reading the whole thing “for meaning” in one pass misses exactly the small changes listed above."
        },
        {
          "kind": "table",
          "head": [
            "What to check",
            "How",
            "The failure it catches"
          ],
          "rows": [
            [
              "Numbers",
              "Every number in the source appears in the rewrite, attached to the same thing",
              "“quantity received” becoming “quantity of cartons returned”"
            ],
            [
              "Units and time spans",
              "Days, weeks, %, $, per month, per user: compare each number’s unit",
              "14 days becoming 14 weeks"
            ],
            [
              "Names",
              "People, companies, products, places, plan names",
              "A supplier’s name dropped"
            ],
            [
              "Links",
              "Same URL, and anchor text that still describes it",
              "A link removed or pointing at the wrong page"
            ],
            [
              "Modal verbs",
              "may, might, can, should, must, will",
              "“may” becoming “must”; an option becoming a rule"
            ],
            [
              "Qualifiers",
              "about, up to, at least, proposed, no evidence, not yet",
              "“proposed review” becoming “the review”"
            ],
            [
              "Scope",
              "Who or what a rule applies to",
              "Appointment transfers becoming cancellations"
            ],
            [
              "New claims",
              "Any sentence that asserts something the source didn’t",
              "“This process works for any supply chain”"
            ]
          ],
          "caption": "A field-by-field check. Allow about a minute per 300 words once you’re used to it."
        },
        {
          "kind": "h3",
          "text": "Steps"
        },
        {
          "kind": "list",
          "ordered": true,
          "items": [
            "List the protected facts before you rewrite. Copy every number with its unit, every name and every link from the source into a short list.",
            "Search the rewrite for each one. Anything you can’t find is either deleted or changed. Decide which.",
            "Diff the two texts word by word. With git installed, `git diff --no-index --word-diff source.txt rewrite.txt` shows every changed word inline, with no repository needed. Any online diff checker does the same.",
            "Read the diff for modal verbs, qualifiers and scope. These don’t show up in a search for numbers, and they change obligations.",
            "Reject outputs with more than one changed fact. Patching a rewrite fact by fact tends to leave one behind. Start again from the source with a lighter setting, or edit the original by hand."
          ]
        },
        {
          "kind": "callout",
          "tone": "caution",
          "title": "Detector scores and fact checks are separate gates",
          "text": [
            "Don’t let a good score rescue a changed fact. In our test the highest-scoring outputs were among the ones that changed meaning. Check fidelity first, then look at anything else."
          ]
        }
      ]
    },
    {
      "id": "product",
      "title": "Where {{brand}} fits",
      "blocks": [
        {
          "kind": "p",
          "text": "{{brand}} Rewrite checks numbers, units, dates and links in its output against your source in code, plus any exact strings you list. A model review then compares meaning sentence by sentence and flags changed names, quotes, dropped qualifiers, conditions and scope changes as claim changes. In strict mode, the default, a changed fact fails the request, the response lists what changed, and it uses no words from your allowance. A model review can miss things, so steps 4 and 5 above are still worth doing on our output and on anyone else’s."
        }
      ]
    },
    {
      "id": "limits",
      "title": "Limits of this test",
      "blocks": [
        {
          "kind": "list",
          "ordered": false,
          "items": [
            "It’s small and uncontrolled: three synthetic sources, one vendor, eight outputs, on one day.",
            "The meaning review was done by an AI model with a fixed checklist, plus exact-string checks. No blind human review was run.",
            "It can’t tell you how often any tool changes facts in general. It shows that it happens, and that a reading for tone won’t catch it."
          ]
        }
      ]
    },
    {
      "id": "next-step",
      "title": "Check the last piece you published",
      "blocks": [
        {
          "kind": "p",
          "text": "Pick the most recent piece that went through any AI rewrite before it was published. Pull the original draft, list its numbers, units, names and links, and search the live version for each one. If one has changed, fix the live page first, then add step 1 above to your publishing checklist."
        }
      ]
    }
  ],
  "sources": [
    {
      "title": "Our test, October 4, 2026",
      "url": "",
      "publisher": "",
      "date": "",
      "note": "three synthetic source texts, eight raw outputs from a commercial humanizer’s basic and deep modes, each checked for protected strings and reviewed for meaning against its source. Internal, not peer reviewed"
    },
    {
      "title": "git diff documentation: --no-index and --word-diff",
      "url": "https://git-scm.com/docs/git-diff",
      "publisher": "Git project",
      "date": "read Oct 4, 2026"
    },
    {
      "title": "Using generative AI content",
      "url": "https://developers.google.com/search/docs/fundamentals/using-gen-ai-content",
      "publisher": "Google Search Central",
      "date": "updated Oct 1, 2026",
      "note": "Advises manual fact-checking of AI-generated content"
    }
  ],
  "faq": [],
  "related": [
    "how-ai-detectors-work",
    "how-readers-spot-ai-writing",
    "{{brandslug}}-vs-naturalwrite"
  ],
  "wordCount": 1012
};
