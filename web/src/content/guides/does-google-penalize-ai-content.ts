// Generated from web/content-drafts/does-google-penalize-ai-content.md by web/content-drafts/build-guides.mjs. Edit the draft, then regenerate.
import type { GuideBody } from "./types";

export const doesGooglePenalizeAiContent: GuideBody = {
  "slug": "does-google-penalize-ai-content",
  "dek": "Google’s position fits in one line of its own spam policy: pages made at scale to manipulate rankings are spam “no matter how it’s created”. Here is what each document says, with dates.",
  "intro": [
    {
      "kind": "p",
      "text": "No, not for being written with AI. Google’s guidance since February 2023 says it rewards helpful content “however it is produced”, and its spam policies, last updated on August 28, 2026, define the problem as many pages “generated for the primary purpose of manipulating search rankings and not helping users”. The test is purpose and value. A page written by a person to fill a keyword grid fails it too."
    },
    {
      "kind": "p",
      "text": "We read Google’s current pages on October 4, 2026. Every quote below links to its page and carries that page’s date."
    }
  ],
  "sections": [
    {
      "id": "what-google-says",
      "title": "What Google’s documents say",
      "blocks": [
        {
          "kind": "table",
          "head": [
            "Document",
            "Date",
            "What it says"
          ],
          "rows": [
            [
              "[Google Search’s guidance about AI-generated content](https://developers.google.com/search/blog/2023/02/google-search-and-ai-content)",
              "Feb 8, 2023",
              "Automation used “with the primary purpose of manipulating ranking” violates the spam policies. Its FAQ adds: “Using AI doesn’t give content any special gains.”"
            ],
            [
              "[Core update and new spam policies](https://developers.google.com/search/blog/2024/03/core-update-spam-policies)",
              "Mar 5, 2024",
              "Introduces scaled content abuse, covering content made “through automation, human efforts, or some combination”."
            ],
            [
              "[Spam policies for Google web search](https://developers.google.com/search/docs/essentials/spam-policies)",
              "Updated Aug 28, 2026",
              "Scaled content abuse is unoriginal content at scale “that provides little to no value to users, no matter how it’s created”."
            ],
            [
              "[Creating helpful, reliable, people-first content](https://developers.google.com/search/docs/fundamentals/creating-helpful-content)",
              "Updated Oct 1, 2026",
              "Asks “Who, How, and Why” about each page, including whether the use of AI is “self-evident to visitors”."
            ],
            [
              "[Using generative AI content](https://developers.google.com/search/docs/fundamentals/using-gen-ai-content)",
              "Updated Oct 1, 2026",
              "AI is “particularly useful when researching a topic”; you should “manually factcheck and review all AI-generated content”."
            ],
            [
              "[Search Quality Rater Guidelines](https://static.googleusercontent.com/media/guidelines.raterhub.com/en//searchqualityevaluatorguidelines.pdf)",
              "Sep 11, 2025",
              "Raters give the Lowest rating to AI content with “little to no effort, little to no originality”."
            ]
          ],
          "caption": "Quotes from Google’s own pages, read October 4, 2026. Docs pages show a “last updated” date; blog posts show the publish date."
        },
        {
          "kind": "figure",
          "id": "google-timeline"
        },
        {
          "kind": "p",
          "text": "Two details in that list deserve attention. The 2024 policy was written to cover people as well as models: Google replaced its old “automatically generated content” policy with one about scale and value. And the rater guidelines, which train the people who evaluate search results for Google, say directly that “the use of Generative AI tools alone does not determine the level of effort or Page Quality rating.” Google also notes that rater scores “don’t directly influence ranking.”"
        }
      ]
    },
    {
      "id": "scaled-content",
      "title": "Scaled content abuse, in plain terms",
      "blocks": [
        {
          "kind": "p",
          "text": "The spam policy gives examples. Paraphrased, they are:"
        },
        {
          "kind": "list",
          "ordered": false,
          "items": [
            "using generative AI or similar tools to produce many pages without adding value for users,",
            "scraping feeds or search results, or running them through synonym swaps, to make many pages,",
            "stitching together content from other pages without adding anything,",
            "spreading the same thin content across several sites to hide the scale,",
            "pages stuffed with search keywords that make little sense to a reader."
          ]
        },
        {
          "kind": "p",
          "text": "Every example is about volume plus missing value. None is about who or what typed the words. A team that writes 400 city pages by hand from one template is closer to this policy than a team that drafts one well-researched guide with a model and checks every fact."
        },
        {
          "kind": "p",
          "text": "The same page now also counts “attempting to manipulate generative AI responses in Google Search” as spam, and it keeps two related policies you should know if you buy or host content: expired domain abuse (buying an old domain “primarily to manipulate search rankings”) and the site reputation policy (content placed on a host site “mainly because of that host’s already-established ranking signals”)."
        }
      ]
    },
    {
      "id": "detectors",
      "title": "Does Google run AI detectors?",
      "blocks": [
        {
          "kind": "p",
          "text": "We found no public statement from Google saying it uses AI-text detectors for ranking, and none saying it doesn’t. What Google has said is narrower. Its 2023 FAQ says its spam systems “analyze patterns and signals to help us identify spam content, however it is produced.” The rater guidelines tell raters to give scaled content the Lowest rating “even if you are unsure of the method of creation”, which suggests authorship isn’t the thing being judged."
        },
        {
          "kind": "p",
          "text": "The best outside evidence points the same way. In July 2025 [Ahrefs](https://ahrefs.com/blog/ai-generated-content-does-not-hurt-your-google-rankings/) checked about 600,000 pages ranking for 100,000 random keywords with its own AI detector and found a correlation of 0.011 between a page’s AI share and its position, “effectively zero”. Most top-ranking pages, 86.5%, contained some AI-generated text. Two caveats: it’s a correlation, and it relies on a detector Ahrefs itself calls imperfect. Our guide on [how AI detectors work](/guides/how-ai-detectors-work) explains why any detector score is a signal and not proof."
        }
      ]
    },
    {
      "id": "what-matters",
      "title": "What does move rankings",
      "blocks": [
        {
          "kind": "p",
          "text": "Google’s people-first page is a list of questions. The ones below are taken from it and from the generative AI page, rewritten as checks you can run on a page today:"
        },
        {
          "kind": "checklist",
          "items": [
            "The page has original information, reporting, research or analysis, not a summary of the pages already ranking.",
            "It answers the query completely enough that the reader doesn’t need to search again.",
            "Someone with real experience of the topic wrote it or checked it, and the page shows who.",
            "If a reader could wonder “how was this made?”, the page says, for example in a note on how you used AI or automation.",
            "Every number, name, quote and link has been checked by a person. Google calls this “critical” for AI-generated content.",
            "The byline is a person or your organisation. Google’s FAQ says giving AI an author byline “is probably not the best way” to disclose it.",
            "You’d publish the page even if search traffic didn’t exist.",
            "Your site isn’t adding pages on many unrelated topics just because they have search volume. Google lists “extensive automation to produce content on many topics” as a warning sign."
          ]
        },
        {
          "kind": "p",
          "text": "Google’s May 2026 [guide for its AI search features](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) says the same thing in other words: don’t recycle what others have said or what “could easily be produced by a generative AI model.”"
        }
      ]
    },
    {
      "id": "our-position",
      "title": "Where we stand",
      "blocks": [
        {
          "kind": "p",
          "text": "{{brand}} is a tool for drafts that a person or team will stand behind: it rewrites toward a writer’s own habits and checks the facts against the source. It is not a way to produce pages at volume. Our [Acceptable Use Policy](/legal/acceptable-use) prohibits using the service to create spam, and to break the content policies of the platform where the output is published, including its rules on AI-generated content. Google’s spam policies are those rules for search. We also don’t promise any search outcome: no tool can, and our terms say so."
        }
      ]
    },
    {
      "id": "limits",
      "title": "Limits of this guide",
      "blocks": [
        {
          "kind": "list",
          "ordered": false,
          "items": [
            "Google doesn’t publish how its ranking systems weigh any signal, so “what moves rankings” is Google’s guidance, not a measured formula.",
            "The Ahrefs study is one company’s correlation analysis with its own detector, published in July 2025.",
            "Google ran spam updates in March, June, August and September 2026, according to its [status dashboard](https://status.search.google.com/summary). We didn’t find AI-specific wording in them, but we didn’t review every announcement in full.",
            "These pages change. Check the “last updated” date on each before you rely on a quote."
          ]
        }
      ]
    },
    {
      "id": "next-step",
      "title": "Check your own site this week",
      "blocks": [
        {
          "kind": "p",
          "text": "Open Search Console, go to Security & Manual Actions, then Manual actions, and confirm the report is empty. Then take your ten pages with the most impressions and run the checklist above on each. A page that fails three or more items is a better use of an afternoon than any new page."
        }
      ]
    }
  ],
  "sources": [
    {
      "title": "Google Search’s guidance about AI-generated content",
      "url": "https://developers.google.com/search/blog/2023/02/google-search-and-ai-content",
      "publisher": "Google Search Central Blog",
      "date": "Feb 8, 2023",
      "note": "Danny Sullivan and Chris Nelson"
    },
    {
      "title": "What web creators should know about our March 2024 core update and new spam policies",
      "url": "https://developers.google.com/search/blog/2024/03/core-update-spam-policies",
      "publisher": "Google Search Central Blog",
      "date": "Mar 5, 2024"
    },
    {
      "title": "Spam policies for Google web search",
      "url": "https://developers.google.com/search/docs/essentials/spam-policies",
      "publisher": "Google Search Central",
      "date": "updated Aug 28, 2026"
    },
    {
      "title": "Creating helpful, reliable, people-first content",
      "url": "https://developers.google.com/search/docs/fundamentals/creating-helpful-content",
      "publisher": "Google Search Central",
      "date": "updated Oct 1, 2026"
    },
    {
      "title": "Google Search’s guidance on using generative AI content on your website",
      "url": "https://developers.google.com/search/docs/fundamentals/using-gen-ai-content",
      "publisher": "Google Search Central",
      "date": "updated Oct 1, 2026"
    },
    {
      "title": "Search Quality Rater Guidelines",
      "url": "https://static.googleusercontent.com/media/guidelines.raterhub.com/en//searchqualityevaluatorguidelines.pdf",
      "publisher": "Google",
      "date": "Sep 11, 2025",
      "note": "Sections 4.6.5 and 4.6.6"
    },
    {
      "title": "Top ways to ensure your content performs well in Google’s AI experiences on Search",
      "url": "https://developers.google.com/search/blog/2025/05/succeeding-in-ai-search",
      "publisher": "Google Search Central Blog",
      "date": "May 21, 2025"
    },
    {
      "title": "Optimizing for AI features in Google Search",
      "url": "https://developers.google.com/search/docs/fundamentals/ai-optimization-guide",
      "publisher": "Google Search Central",
      "date": "updated Jul 10, 2026"
    },
    {
      "title": "Google Search Status Dashboard",
      "url": "https://status.search.google.com/summary",
      "publisher": "Google",
      "date": "read Oct 4, 2026"
    },
    {
      "title": "AI-generated content does not hurt your Google rankings",
      "url": "https://ahrefs.com/blog/ai-generated-content-does-not-hurt-your-google-rankings/",
      "publisher": "Ahrefs",
      "date": "Jul 7, 2025",
      "note": "Si Quan Ong"
    }
  ],
  "faq": [
    {
      "q": "Should we label AI-assisted content?",
      "a": [
        "Google says disclosure is useful where a reader “might think ‘How was this created?’”. For a product page lightly edited with AI, most readers won’t wonder. For a review, a news piece or advice, a short note on how you used AI is the safer choice. Separate rules can apply: the EU AI Act’s transparency duties have applied since August 2, 2026."
      ]
    },
    {
      "q": "Will a page drop if an AI detector flags it?",
      "a": [
        "We know of no evidence that Google uses third-party detector scores. A detector flag tells you how a tool reads the text. Google’s documents tell you what Google reads: purpose, originality and value."
      ]
    },
    {
      "q": "Is AI-translated or AI-summarized content scaled content abuse?",
      "a": [
        "Not by itself. The policy is about many pages made mainly to rank with little value added. Translation or summarizing done at scale without review, on pages nobody needed, fits that description. A reviewed translation of a useful page doesn’t."
      ]
    }
  ],
  "related": [
    "how-ai-detectors-work",
    "why-ai-content-sounds-the-same",
    "how-readers-spot-ai-writing"
  ],
  "wordCount": 1504
};
