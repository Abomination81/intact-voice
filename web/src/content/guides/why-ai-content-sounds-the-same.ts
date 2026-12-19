// Generated from web/content-drafts/why-ai-content-sounds-the-same.md by web/content-drafts/build-guides.mjs. Edit the draft, then regenerate.
import type { GuideBody } from "./types";

export const whyAiContentSoundsTheSame: GuideBody = {
  "slug": "why-ai-content-sounds-the-same",
  "dek": "When most teams draft with the same few models, the drafts drift toward each other. The studies that measured it, why it happens, and the one input that stays yours.",
  "intro": [
    {
      "kind": "p",
      "text": "Ask two content teams to write about the same topic with the same model and you’ll get two drafts with the same outline, the same examples and often the same opening move. Several studies have now measured this, in fiction, in essays and in company blog posts, and they agree on the direction: AI help makes each piece better on average and the whole set more alike."
    }
  ],
  "sections": [
    {
      "id": "evidence",
      "title": "What the studies measured",
      "blocks": [
        {
          "kind": "p",
          "text": "The clearest experiment is [Doshi and Hauser](https://www.science.org/doi/10.1126/sciadv.adn5290) (Science Advances, July 2024). 293 people wrote eight-sentence stories; some could ask GPT-4 for story ideas. With up to five AI ideas available, outside judges rated the stories 8.1% more novel and 9.0% more useful, with most of the gain going to the less creative writers. The same stories were also more alike. The authors measured how close each story sat to the others in its group: access to AI ideas raised that similarity by an amount equal to 10.7% of the full spread of scores in the human-only group (one AI idea) and 8.9% (five ideas)."
        },
        {
          "kind": "figure",
          "id": "sameness-doshi"
        },
        {
          "kind": "p",
          "text": "Other studies point the same way:"
        },
        {
          "kind": "list",
          "ordered": false,
          "items": [
            "[Padmakumar and He](https://arxiv.org/abs/2309.05196) (ICLR 2024) found that writing essays with an instruction-tuned model, InstructGPT, made different authors’ essays more alike, while writing with the base GPT-3 model didn’t. The loss of diversity came from the text the model contributed.",
            "The [Artificial Hivemind](https://arxiv.org/abs/2510.22954) study (NeurIPS 2025) put 26,000 open-ended prompts to many models and found both repetition within each model and “strikingly similar outputs” across different models.",
            "[Graphite’s September 2026 study](https://graphite.io/five-percent/research/ai-tells), vendor research with a single fixed prompt, found that “every model’s writing is closer to at least one other model than to human writing.”",
            "In [SlopShape](https://arxiv.org/abs/2609.15369) (September 2026), human company blog posts sat at the 83.5th rarity percentile on average and AI posts on the same topics at the 43.6th: the human posts were much less like their neighbours."
          ]
        },
        {
          "kind": "p",
          "text": "So switching models doesn’t get you far. The models resemble each other more than any of them resembles a person."
        }
      ]
    },
    {
      "id": "why",
      "title": "Why it happens",
      "blocks": [
        {
          "kind": "p",
          "text": "The best-supported explanation is how chat models are trained after pre-training. Tuning a model on human preferences narrows the range of next words it considers likely. One study measured the effective number of options shrinking by a factor of 2 to 5 overall, and from about 12 to 1.2 at the start of a response ([Yang, Li and Holtzman](https://arxiv.org/abs/2506.17871), 2025). Raters tend to prefer familiar, organised, agreeable text, and the models learn that preference. Every major model goes through a version of this process, which is why they converge on each other."
        },
        {
          "kind": "p",
          "text": "For a content team, the practical result is simple. The first idea a model gives you is the first idea it gives your competitors, and asking it to “be more creative” doesn’t change much. Giving it samples of your writing helps less than you’d hope for blog posts: in [Wang et al.](https://arxiv.org/abs/2509.14543) (2025), models given five samples of an author’s writing got close on news and email style and stayed generic on blogs and forum posts."
        }
      ]
    },
    {
      "id": "own-material",
      "title": "What doesn’t converge",
      "blocks": [
        {
          "kind": "p",
          "text": "The Padmakumar and He result holds the useful detail: the human-written parts of those essays stayed diverse. Sameness enters through the text the model supplies. Material the model never saw can’t converge with anyone else’s, because nobody else has it."
        },
        {
          "kind": "table",
          "head": [
            "The model can supply",
            "Only your team can supply"
          ],
          "rows": [
            [
              "A statistic anyone can cite",
              "Your own counts: tickets, refunds, hours, prices, conversion rates"
            ],
            [
              "“Many teams struggle with…”",
              "The exact question a customer asked last week, in their words"
            ],
            [
              "The standard advice on the topic",
              "Where you disagree with it, and what happened when you tried"
            ],
            [
              "A generic example",
              "A named tool, a date, a version number, a mistake you made"
            ],
            [
              "A tidy summary",
              "A caveat you’d only know from doing the work"
            ]
          ],
          "caption": "The right-hand column is what the SlopShape study found marks human posts: real dates, named sources, things to use, a challenged default and the reader’s own situation."
        },
        {
          "kind": "p",
          "text": "This is also what readers and search engines are looking for. Google’s own guidance asks whether a page offers “original information, reporting, research, or analysis” (see our guide to [what Google says about AI content](/guides/does-google-penalize-ai-content))."
        }
      ]
    },
    {
      "id": "method",
      "title": "A working method",
      "blocks": [
        {
          "kind": "list",
          "ordered": true,
          "items": [
            "Collect material before you open a model. Answer four questions in a few lines each: What are the real numbers? What’s one specific case, with the names of things? What do we do differently from the standard advice? What can the reader use directly: a link, a template, a script, a price?",
            "Ask for several angles and drop the first. Have the model list three or four approaches, name the one everyone would write (usually the listicle or the “ultimate guide”), and pick another that your material supports.",
            "Write the draft from your notes. Keep your sentences wherever they exist. Use the model to order, cut and connect them.",
            "Don’t ask for a polish of the whole piece. A full rewrite replaces your wording with the model’s, which is exactly the part that converges. Ask for specific fixes instead.",
            "Compare with what already ranks. Search your topic, open the top five results and write down their headings. If your outline matches theirs, change the angle before you edit a sentence."
          ]
        }
      ]
    },
    {
      "id": "limits",
      "title": "Limits of this evidence",
      "blocks": [
        {
          "kind": "list",
          "ordered": false,
          "items": [
            "Doshi and Hauser studied short stories by online participants with ideas from GPT-4, not company blogs. The effect sizes are modest.",
            "Graphite’s model comparison is vendor research on one prompt; SlopShape is an unreviewed single-author preprint from a company that sells a checker.",
            "No study we know of has measured brand-voice convergence in marketing directly. We’re applying results from neighbouring settings, and we’d change this guide if better evidence appeared."
          ]
        }
      ]
    },
    {
      "id": "next-step",
      "title": "Next step: put your outlines side by side",
      "blocks": [
        {
          "kind": "p",
          "text": "Take your three most recent posts and the closest post from two competitors on each topic. Copy only the headings into a table, one column per post. If the headings could swap between columns without anyone noticing, write your next post from the four intake questions above before you ask a model for anything."
        }
      ]
    }
  ],
  "sources": [
    {
      "title": "Generative AI enhances individual creativity but reduces the collective diversity of novel content",
      "url": "https://www.science.org/doi/10.1126/sciadv.adn5290",
      "publisher": "Doshi and Hauser, Science Advances",
      "date": "Jul 12, 2024"
    },
    {
      "title": "Does writing with language models reduce content diversity?",
      "url": "https://arxiv.org/abs/2309.05196",
      "publisher": "Padmakumar and He, ICLR",
      "date": "2024"
    },
    {
      "title": "Artificial Hivemind: the open-ended homogeneity of language models (and beyond)",
      "url": "https://arxiv.org/abs/2510.22954",
      "publisher": "Jiang et al., NeurIPS Datasets and Benchmarks",
      "date": "Oct 27, 2025"
    },
    {
      "title": "AI Tells",
      "url": "https://graphite.io/five-percent/research/ai-tells",
      "publisher": "Graphite",
      "date": "Sep 16, 2026",
      "note": "Vendor study, one fixed prompt"
    },
    {
      "title": "SlopShape: identifying AI-generated commercial web content, v3",
      "url": "https://arxiv.org/abs/2609.15369",
      "publisher": "arXiv 2609.15369",
      "date": "Sep 28, 2026",
      "note": "Jochen Madler (Sitefire)"
    },
    {
      "title": "LLM probability concentration: how alignment shrinks the generative horizon",
      "url": "https://arxiv.org/abs/2506.17871",
      "publisher": "Yang, Li and Holtzman, arXiv",
      "date": "Jun 2025 (revised Sep 2026)"
    },
    {
      "title": "Catch me if you can? Not yet: LLMs still struggle to imitate the implicit writing styles of everyday authors",
      "url": "https://arxiv.org/abs/2509.14543",
      "publisher": "Wang et al., arXiv",
      "date": "Sep 18, 2025"
    },
    {
      "title": "Creating helpful, reliable, people-first content",
      "url": "https://developers.google.com/search/docs/fundamentals/creating-helpful-content",
      "publisher": "Google Search Central",
      "date": "updated Oct 1, 2026"
    }
  ],
  "faq": [],
  "related": [
    "how-readers-spot-ai-writing",
    "ai-rewrite-changed-my-facts",
    "does-google-penalize-ai-content"
  ],
  "wordCount": 1147
};
