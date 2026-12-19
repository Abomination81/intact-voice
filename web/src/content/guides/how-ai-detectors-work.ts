// Generated from web/content-drafts/how-ai-detectors-work.md by web/content-drafts/build-guides.mjs. Edit the draft, then regenerate.
import type { GuideBody } from "./types";

export const howAiDetectorsWork: GuideBody = {
  "slug": "how-ai-detectors-work",
  "dek": "Every AI detector measures a stand-in for authorship, and each one measures a different stand-in. That’s why two tools can read the same paragraph in opposite ways, and why a score is a signal you weigh, not proof.",
  "intro": [
    {
      "kind": "p",
      "text": "On October 4, 2026 we sent the same 197-word sample to two AI detectors. One, a paid detection API, returned a score we read as about 88% AI. The other, a free public website, reported 0% AI and 100% human-written. Same text, same day, opposite answers."
    },
    {
      "kind": "p",
      "text": "Neither result tells you who wrote the sample. (It was drafted inside an AI-assisted project, so neither tool had a clean case.) What the pair shows is that a detector score depends on which detector you ask, and at 197 words both were working near the edge of what text that short can support."
    },
    {
      "kind": "figure",
      "id": "detector-disagreement"
    }
  ],
  "sections": [
    {
      "id": "five-methods",
      "title": "Five ways to measure, five different questions",
      "blocks": [
        {
          "kind": "p",
          "text": "No detector identifies an author. Each one measures something that tends to go with machine writing."
        },
        {
          "kind": "table",
          "head": [
            "Method",
            "What it measures",
            "Examples",
            "Where it fails"
          ],
          "rows": [
            [
              "Statistical (“zero-shot”)",
              "How predictable each word is to a language model",
              "DetectGPT, Binoculars, early GPTZero",
              "One paraphrase breaks it; flags plain, formulaic and non-native writing"
            ],
            [
              "Trained classifiers",
              "How closely the text matches the default assistant voice, over several sentences",
              "Pangram, GPTZero, Turnitin, Originality.ai, Copyleaks",
              "Unreliable on short text; often flags human text lightly polished by AI; misses 10% to 18% when a model imitates a writer’s style"
            ],
            [
              "Watermarks",
              "A pattern the model provider hid in its own word choices, readable only with its key",
              "Google’s SynthID; Anthropic announced one for Claude in August 2026",
              "Only covers that provider’s models; needs a reasonable length; a full rewrite removes it; few people can run the check"
            ],
            [
              "Structure",
              "How the argument is organised: announced thesis, summary stage, restated close",
              "SlopShape (research)",
              "Unreviewed; called about 7% of human posts AI in its own test"
            ],
            [
              "Expert readers",
              "Vocabulary clusters, formulaic structure, missing originality",
              "Editors and heavy AI users",
              "Slow, and only as good as the reader"
            ]
          ],
          "caption": "Based on the published research summarised in our [research page](/guides/research). Statistical methods are now mostly found in free tools; commercial vendors use trained classifiers."
        },
        {
          "kind": "p",
          "text": "The first two families respond to fluent, low-surprise prose sustained over many sentences. They don’t look for a word list or for em dashes. That’s why one edited sentence rarely changes a verdict, and why an AI rewrite of a whole human paragraph often does."
        }
      ]
    },
    {
      "id": "short-text",
      "title": "Why short text is unreliable",
      "blocks": [
        {
          "kind": "p",
          "text": "Detectors need enough text to separate a pattern from chance, and the vendors say so in their own documentation:"
        },
        {
          "kind": "figure",
          "id": "detector-minimums"
        },
        {
          "kind": "list",
          "ordered": false,
          "items": [
            "Pangram’s model card sets a minimum input of 50 words.",
            "Turnitin asks for “at least 300 words of prose text in a long-form writing format”.",
            "Copyleaks requires at least 350 characters, about 60 words, and suggests testing around 350 words.",
            "Watermark checks need length too. The original watermark paper ([Kirchenbauer et al.](https://arxiv.org/abs/2301.10226)) ran its main tests on 200-token passages, roughly 150 words."
          ]
        },
        {
          "kind": "p",
          "text": "An early study found that both people and automatic detectors get better as excerpts get longer, and that even multi-sentence excerpts fooled expert raters over 30% of the time ([Ippolito et al.](https://arxiv.org/abs/1911.00650), ACL 2020). A short social post or a product description can fall below most of these floors."
        }
      ]
    },
    {
      "id": "false-positives",
      "title": "False positives land on predictable writers",
      "blocks": [
        {
          "kind": "p",
          "text": "The best-known result is [Liang et al.](https://arxiv.org/abs/2304.02819) (2023): seven detectors flagged essays by non-native English writers as AI at an average rate of 61.22%. That bias belonged mainly to perplexity-based tools, which mistake plain vocabulary for machine text. Retrained commercial classifiers report much lower rates on these groups, though those figures are mostly the vendors’ own."
        },
        {
          "kind": "p",
          "text": "Other patterns hold across studies:"
        },
        {
          "kind": "list",
          "ordered": false,
          "items": [
            "Formulaic and concise writing is flagged more, because it’s predictable. Constrained genres such as recipes, legal boilerplate and product specs are hard cases.",
            "Light AI polish on human writing gets flagged. In [APT-Eval](https://arxiv.org/abs/2502.15666) (Saha and Feizi, 2025), “extremely minor” polishing by the small Llama-2-7B model got 32.31% of human texts flagged by ZeroGPT, 42.56% by Pangram and 64.71% by GPTZero, all early-2025 versions.",
            "Base rates multiply small errors. When Vanderbilt [disabled Turnitin’s AI detector](https://www.vanderbilt.edu/brightspace/2023/08/16/guidance-on-ai-detection-and-why-were-disabling-turnitins-ai-detector/) in August 2023, it noted that a 1% false-positive rate across its 75,000 yearly submissions would mean about 750 papers wrongly flagged."
          ]
        }
      ]
    },
    {
      "id": "best-results",
      "title": "What the best results show",
      "blocks": [
        {
          "kind": "p",
          "text": "The strongest current classifiers are much better than the 2023 tools. OpenAI withdrew its own classifier in July 2023 after it caught only 26% of AI text. In an [Epoch AI test](https://the-decoder.com/ai-text-detectors-struggle-when-language-models-mimic-an-authors-style/) reported in July 2026, Pangram, GPTZero and Originality.ai missed at most 0.7% of plainly prompted AI text, and Pangram and GPTZero flagged none of 495 human passages."
        },
        {
          "kind": "p",
          "text": "The same test shows the limit. When models were given five samples of an author’s writing and asked to imitate it, Pangram missed 10%, GPTZero 11% and Originality.ai 18%; in scientific writing the misses rose to 24% to 29%. Going further, fine-tuning a model on an author’s complete works cut detection from 97% to 3% in a [2025 study](https://arxiv.org/abs/2510.13939) by Chakrabarty and colleagues. And readers who use AI heavily themselves did better than most tools: a majority vote of five such readers misclassified 1 of 300 articles in [Russell, Karpinska and Iyyer](https://arxiv.org/abs/2501.15654) (ACL 2025)."
        },
        {
          "kind": "p",
          "text": "Detection of plain, unedited assistant output is close to solved. Detection of writing as people actually produce it, edited, mixed and imitated, isn’t."
        }
      ]
    },
    {
      "id": "reading-a-score",
      "title": "How to read a score",
      "blocks": [
        {
          "kind": "checklist",
          "items": [
            "Check the length first. Below the tool’s own minimum, set the score aside.",
            "Note the tool and its version. Scores from different tools aren’t on the same scale, and a model update can move them.",
            "Look for reasons. A tool that highlights sentences and says why gives you something to check; a single percentage doesn’t.",
            "Run a second tool. If two detectors disagree, treat the question as open.",
            "Compare against the writer’s own baseline: how does the same tool score pieces you know they wrote?",
            "Never act on a score alone. Turnitin says its score “should not be used as the sole basis for adverse actions”, and GPTZero suggests using its result “as a conversation starter, and not as the final verdict”."
          ]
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
            "Our two-detector example is one 197-word sample on one day. We’ve left both tools unnamed because one result was read from an API score whose scale we had to infer, and a single sample says nothing about either tool’s general accuracy.",
            "Most vendor accuracy figures are measured by the vendors on data they chose. Independent tests of the newest production models are scarce.",
            "Detectors and models both change every few months. Dates matter on every number here."
          ]
        }
      ]
    },
    {
      "id": "next-step",
      "title": "Build your own baseline",
      "blocks": [
        {
          "kind": "p",
          "text": "Pick five pieces a person on your team wrote before 2022, each over 300 words, and run them through the detector you use. Write down the scores. That’s your false-positive baseline for that tool on your kind of writing, and it’s the number to remember the next time a score looks alarming."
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
      "note": "one 197-word synthetic sample sent to a paid detection API and a free public detector website. Internal, not peer reviewed"
    },
    {
      "title": "GPT detectors are biased against non-native English writers",
      "url": "https://arxiv.org/abs/2304.02819",
      "publisher": "Liang et al., Patterns",
      "date": "2023"
    },
    {
      "title": "Automatic detection of generated text is easiest when humans are fooled",
      "url": "https://arxiv.org/abs/1911.00650",
      "publisher": "Ippolito et al., ACL",
      "date": "2020"
    },
    {
      "title": "Pangram 3.2 model card",
      "url": "https://www.pangram.com/research/model-card/pangram-3-2",
      "publisher": "Pangram",
      "date": "Feb 27, 2026"
    },
    {
      "title": "Using the AI Writing Report",
      "url": "https://guides.turnitin.com/hc/en-us/articles/22774058814093-Using-the-AI-Writing-Report",
      "publisher": "Turnitin",
      "date": "read Oct 4, 2026"
    },
    {
      "title": "Minimum character count for the AI Detector",
      "url": "https://help.copyleaks.com/s/article/WhatistheminimumcharactercountneededforacheckwiththeAIDetector681cd27608aae",
      "publisher": "Copyleaks Help Center",
      "date": "read Oct 4, 2026"
    },
    {
      "title": "A watermark for large language models",
      "url": "https://arxiv.org/abs/2301.10226",
      "publisher": "Kirchenbauer et al., ICML",
      "date": "2023"
    },
    {
      "title": "Almost AI, almost human: the challenge of detecting AI-polished writing (APT-Eval)",
      "url": "https://arxiv.org/abs/2502.15666",
      "publisher": "Saha and Feizi, arXiv",
      "date": "May 2025"
    },
    {
      "title": "GPTZero’s AI detection technology",
      "url": "https://gptzero.me/technology",
      "publisher": "GPTZero",
      "date": "read Oct 4, 2026"
    },
    {
      "title": "Guidance on AI detection and why we’re disabling Turnitin’s AI detector",
      "url": "https://www.vanderbilt.edu/brightspace/2023/08/16/guidance-on-ai-detection-and-why-were-disabling-turnitins-ai-detector/",
      "publisher": "Vanderbilt University",
      "date": "Aug 16, 2023"
    },
    {
      "title": "New AI classifier for indicating AI-written text",
      "url": "https://openai.com/index/new-ai-classifier-for-indicating-ai-written-text/",
      "publisher": "OpenAI",
      "date": "Jan 31, 2023",
      "note": "Withdrawn Jul 20, 2023"
    },
    {
      "title": "AI text detectors struggle when language models mimic an author’s style",
      "url": "https://the-decoder.com/ai-text-detectors-struggle-when-language-models-mimic-an-authors-style/",
      "publisher": "The Decoder",
      "date": "Jul 19, 2026",
      "note": "Reporting an Epoch AI study"
    },
    {
      "title": "Readers prefer outputs of AI trained on copyrighted books over expert human writers",
      "url": "https://arxiv.org/abs/2510.13939",
      "publisher": "Chakrabarty et al., arXiv",
      "date": "revised Mar 2026"
    },
    {
      "title": "People who frequently use ChatGPT for writing tasks are accurate and robust detectors of AI-generated text",
      "url": "https://arxiv.org/abs/2501.15654",
      "publisher": "Russell, Karpinska and Iyyer, ACL",
      "date": "2025"
    },
    {
      "title": "How Claude’s text watermark works",
      "url": "https://www.anthropic.com/news/claude-text-watermark",
      "publisher": "Anthropic",
      "date": "Aug 14, 2026"
    },
    {
      "title": "Substack adds tool that detects AI-generated content",
      "url": "https://mashable.com/tech/substack-ai-detection-tool-pengram",
      "publisher": "Mashable",
      "date": "Jul 22, 2026"
    }
  ],
  "faq": [
    {
      "q": "Can a detector prove a text was written by AI?",
      "a": [
        "No. Every method gives a probability or a signal. Watermarks come closest, because they test for a specific provider’s key, but they only cover that provider’s models and disappear after a full rewrite."
      ]
    },
    {
      "q": "Why did my own writing get flagged?",
      "a": [
        "The usual reasons are length (too short to judge), predictability (plain, formulaic or template-driven text) and AI polishing (a grammar or “improve” pass that rewrote sentences). Run a longer sample, and check whether any tool rewrote the text before you scanned it."
      ]
    },
    {
      "q": "Do platforms run these detectors on posts?",
      "a": [
        "Some do. Substack has let readers run a Pangram scan on posts longer than 100 words since July 21, 2026 ([Mashable](https://mashable.com/tech/substack-ai-detection-tool-pengram)), and LinkedIn runs its own classifiers alongside a report button added on July 30, 2026. Google has published no statement that it uses AI detectors for search ranking; see [what Google says about AI content](/guides/does-google-penalize-ai-content)."
      ]
    }
  ],
  "related": [
    "does-google-penalize-ai-content",
    "how-readers-spot-ai-writing",
    "ai-rewrite-changed-my-facts"
  ],
  "wordCount": 1508
};
