#!/usr/bin/env python3
"""slopless checker: flags the measurable habits of default AI prose in a draft.

It's an editor's lint pass, not an AI detector. It never outputs an "AI
probability". Every finding points at a line and a matched span, so you can
decide whether it's a real problem in context.

Usage:
    python3 check.py draft.md --platform x|thread|linkedin|blog [--json] [--strict]
    cat draft.md | python3 check.py - --platform linkedin
    python3 check.py rewrite.md --source original.md      (also checks that numbers and links survived)

Stdlib only. Sources for each rule are in references/patterns.md.
"""
import argparse
import json
import re
import statistics
import sys
from pathlib import Path

APOS = "['’]"
PLACEHOLDER = re.compile(r"\[NEED\b[^\]]*\]")
MAX_PLACEHOLDERS = 6

# ---------------------------------------------------------------- rule tables
# (id, regex, level, advice). level: FIX = strong, LOOK = weak alone, CLUSTER = only counts in numbers.

STRUCTURE_RULES = [
    ("roadmap", r"(?i)\bin this (?:post|article|guide|thread|piece|blog|newsletter|video)\b", "FIX",
     "Announces the thesis/structure up front (93% of AI posts vs 51% of human posts in SlopShape). Start with the thing itself."),
    ("roadmap", rf"(?i)\b(?:we|I){APOS}ll (?:cover|explore|walk (?:you )?through|break down|dive into|look at|unpack|go over)\b", "FIX",
     "Roadmap sentence. Readers don't need the table of contents; just start."),
    ("roadmap", rf"(?i)\bhere{APOS}s (?:what you need to know|everything you need to know|a breakdown)\b", "FIX",
     "Roadmap/throat-clearing. Delete and lead with the first real point."),
    ("roadmap", rf"(?i)\blet{APOS}s (?:dive|delve|explore|break (?:it|this|that) down|unpack|take a (?:closer |deeper )?look|get (?:into it|started))\b", "FIX",
     "Chatbot-style opener. Cut it."),
    ("roadmap", r"(?i)\b(?:by the end of this|without further ado|buckle up)\b", "FIX",
     "Throat-clearing. Cut it."),
    ("chat-leftover", rf"(?i)\b(?:great question|I hope this helps|as an AI\b|as of my (?:last )?knowledge|let me know if you{APOS}d like)", "FIX",
     "Assistant-chat residue. Delete."),
    ("old-vs-new", r"(?i)\b(?:gone are the days|the old way\b|the traditional (?:way|approach|method)s?|traditionally,|legacy (?:systems?|approach(?:es)?|tools?|methods?)"
                   r"|outdated (?:methods?|approach(?:es)?|tools?)|no longer (?:enough|sufficient|cuts it)|next[- ]generation|the modern (?:way|approach)"
                   r"|modern (?:teams|businesses|marketers|sellers|buyers|consumers)|the future of|a new era|the new (?:standard|normal))\b", "LOOK",
     "Old-way-vs-new-way / 'modern approach' framing (76% of AI posts vs 26% of human posts). Keep it only if you really switched, and say when."),
]

PHRASE_RULES = [
    ("negative-parallelism", r"(?i)\bnot (?:just |only |merely |simply )?(?:a|an|the|about|because|to|for|in|on|just|some|your|my|our|their)\b[^.!?\n]{1,50}?,? but (?:also |rather )?(?:a|an|the|about|because|to|for|in|on|your|my|our|their|rather|also)\b", "LOOK",
     "'Not X but Y' frame (up to 6.3x the human rate). Keep only if X is a belief your reader really holds; otherwise state Y."),
    ("negative-parallelism", rf"(?i)\b(?:it|this|that){APOS}?s not (?:just |only |about )?[^.!?\n]{{1,60}}[.,;:—–-]\s*(?:it|this|that){APOS}?s\b", "FIX",
     "'It's not X. It's Y.' is the most recognised AI construction. Say what it is."),
    ("negative-parallelism", rf"(?i)\b(?:isn|wasn|aren|doesn){APOS}t (?:just |only |about )?[^.!?\n]{{1,50}}[.;:—–]\s*(?:it|this|that|they)(?:{APOS}s|{APOS}re| is| are)\b", "LOOK",
     "Negate-then-reframe. State the claim directly unless the negation corrects something specific."),
    ("negative-parallelism", r"(?i)\bno [^,.;:!?\n]{2,30}, no [^,.;:!?\n]{2,30}[,.]\s*(?:just|only)\b", "FIX",
     "'No X, no Y, just Z.' Formula. Rewrite plainly."),
    ("negative-parallelism", r"(?i)\bless (?:about )?[^,.;!?\n]{2,40},? (?:and )?more (?:about )?\b", "LOOK",
     "'Less X, more Y' comparison (a current Claude habit: 82x the human rate in 2026 vendor data)."),
    ("corrective-framing", r"(?i)\b(?:rather than|not just|not simply|not merely|instead of|is more than)\b", "CLUSTER",
     "Corrective framing ('rather than', 'not just'): 12x the human rate in the newest GPT. Say what the thing is."),
    ("participial-rider", r",\s+(?:highlighting|underscoring|reflecting|showcasing|emphasi[sz]ing|fostering|cementing|solidifying|signall?ing|demonstrating|illustrating|paving the way|marking|reinforcing|creating a sense)\b", "LOOK",
     "Trailing '-ing' analysis clause (GPT-4o uses these 5.3x the human rate). End the sentence, or say what actually follows."),
    ("inflation", r"(?i)\b(?:stands? as|serves? as|acts? as|functions? as) (?:a |an |the )?", "LOOK",
     "Copula avoidance. Usually 'is' is better."),
    ("inflation", r"(?i)\b(?:a |is a )?testament to\b", "FIX", "Significance inflation. Cut or say the concrete thing."),
    ("inflation", r"(?i)\bplays? an? (?:pivotal|crucial|vital|key|important|significant|central|critical) role\b", "FIX",
     "Stock phrase. Say what it does."),
    ("inflation", rf"(?i)\bin today{APOS}s (?:fast-paced|digital|ever-changing|rapidly evolving|modern|competitive|busy|world)\b", "FIX",
     "Stock opener. Cut."),
    ("inflation", r"(?i)\bever-(?:evolving|changing|growing)\b|\bin the (?:realm|world) of\b|\b(?:rich|vibrant) tapestry\b|\bat the (?:heart|core) of\b|\bnavigat\w* the (?:complexities|landscape|challenges|world)\b", "FIX",
     "Stock AI phrase. Replace with the specific thing."),
    ("inflation", r"(?i)\bmore than just\b|\bnot only\b[^.!?\n]{2,80}\bbut also\b", "LOOK", "Inflation frame. Usually cuttable."),
    ("inflation", r"(?i)\bwithout (?:sacrificing|compromising)\b", "LOOK",
     "'Without sacrificing' avoids the trade-off (4-8x the human rate). Name the real cost instead."),
    ("inflation", rf"(?i)\b(?:(?:this|it|that) matters because|why (?:it|this|that) matters|here{APOS}s why (?:it|this|that) matters)\b", "LOOK",
     "Flagged importance ('matters because': 130x+ the human rate). Show the consequence instead of announcing it."),
    ("inflation", rf"(?i)\bwhether you{APOS}re (?:a |an )?[^.!?\n]{{2,40}}\bor\b", "LOOK",
     "'Whether you're a beginner or a pro' audience-hedge. Pick your reader."),
    ("hedge-cluster", rf"(?i)\b(?:according to|based on|appears to|it seems that|it{APOS}s worth noting|it{APOS}s important to (?:note|remember)|notably|importantly|ultimately|in essence|not necessarily)\b", "CLUSTER",
     "Impersonal hedges/connectors (Claude's measured markers include 'according to', 'based on', 'appears to')."),
]
# (min hits, min hits per 1,000 words) before a CLUSTER rule is reported
CLUSTER_MIN = {"hedge-cluster": (3, 0.0), "corrective-framing": (3, 5.0)}

HOOK_RULES = [
    ("hook-formula", rf"(?i)\bhere{APOS}s the (?:thing|kicker|catch|truth|deal|secret|problem)\b", "FIX", "Templated hook. Just say the thing."),
    ("hook-formula", r"(?i)\bthe (?:catch|result|kicker|twist|best part|worst part|secret|truth|answer|problem|lesson)\?", "FIX",
     "Question-reveal bridge ('The result?'). Say it straight."),
    ("hook-formula", rf"(?i)\b(?:let that sink in|read that again|plot twist|unpopular opinion|hot take|stop scrolling|this changes everything|game[- ]changer|I{APOS}ll say it again)\b", "FIX",
     "Engagement-bait formula."),
    ("hook-formula", rf"(?i)^\s*here{APOS}s (?:why|how|what (?:happened|I learned))\s*[:.]", "LOOK", "Dramatic-reveal bridge."),
    ("hook-formula", rf"(?i)\b(?:most|99%(?: of)?) people (?:don{APOS}t|won{APOS}t|never|will never)\b", "LOOK", "'Most people don't...' hook."),
]

CTA_CLOSER = re.compile(
    rf"(?i)(?:what do you think|what are your thoughts|thoughts\?|agree\?|let me know in the comments|comment below|in the comments"
    rf"|drop (?:a|your) (?:comment|thoughts)|share your (?:thoughts|experience)|follow (?:me )?for more|repost (?:if|to)|♻|like and share"
    rf"|what{APOS}s your (?:take|experience)|I{APOS}d love to hear|ask me anything|happy to (?:share|help|chat)|feel free to (?:reach out|DM|message)"
    rf"|(?:DM|message) me (?:if|for)|hit me up)"
)

RECAP_LINE = re.compile(
    r"(?i)^\s*(?:#+\s*)?(?:\*\*)?(?:key takeaways?|final thoughts|in conclusion|conclusion|the bottom line|bottom line|to sum (?:it )?up|in summary|summary|wrapping up|tl;?dr|in short|the takeaway)\b"
)

# Measured over-used style words (Kobak, Liang, Reinhart, Juzek & Ward, Wikipedia).
# Scored by density of DISTINCT words; a single hit is never flagged. Lists like this
# age within about one model release, so this is a light final pass.
STYLE_SET = set("""delve delves delving underscore underscores underscored underscoring showcase showcases showcasing pivotal
crucial intricate intricacies comprehensive notably additionally testament tapestry realm boasts meticulous meticulously
commendable seamless seamlessly robust leverage leveraging landscape vibrant nuanced multifaceted paramount bustling resonate
resonates elevate elevates empower empowers empowering unlock unlocks harness streamline streamlines cutting-edge holistic
synergy furthermore moreover invaluable noteworthy embark captivating transformative foster fosters fostering enhance enhances
enhancing insights profound camaraderie palpable amidst interplay ever-evolving journey navigate navigating unwavering
endeavor endeavour beacon symphony""".split())

STOP = set("""a about above after again against all am an and any are as at be because been before being below between both but by
can could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in
into is it its itself just me more most my myself no nor not now of off on once only or other our ours ourselves out over own same she should
so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what
when where which while who whom why will with would you your yours yourself yourselves also like get got one really thing things much many
make made even still well way want need know it's that's you're don't""".split())

EMOJI = re.compile("[\U0001F300-\U0001FAFF☀-➿⭐⬆↔-↪✅❌✨]")
KEYCAP = re.compile("^[0-9#*]️?⃣|^\U0001F51F")
WORD = re.compile(r"[A-Za-z][A-Za-z'’-]*")
HASHTAG = re.compile(r"(?<![\w&/])#[A-Za-z]\w+")


# ---------------------------------------------------------------- helpers

def clean(text):
    """Blank out things we shouldn't lint while keeping line numbers stable."""
    def blank(m):
        return re.sub(r"[^\n]", " ", m.group(0))
    text = re.sub(r"<!--.*?-->", blank, text, flags=re.S)
    text = re.sub(r"\A---\n.*?\n---\n", blank, text, flags=re.S)
    text = re.sub(r"```.*?```", blank, text, flags=re.S)
    text = re.sub(r"`[^`\n]+`", blank, text)
    text = PLACEHOLDER.sub(blank, text)
    text = re.sub(r"https?://\S+|www\.\S+", lambda m: "URL" + " " * (len(m.group(0)) - 3), text)
    return text


def paragraphs(text):
    """Return list of (start_line, [lines]) for blank-line separated blocks."""
    out, cur, start = [], [], None
    for i, line in enumerate(text.split("\n"), 1):
        if line.strip():
            if start is None:
                start = i
            cur.append(line)
        elif cur:
            out.append((start, cur))
            cur, start = [], None
    if cur:
        out.append((start, cur))
    return out


def is_heading(line):
    return re.match(r"\s*#+\s", line) is not None


def is_list_item(line):
    s = line.strip()
    return bool(re.match(r"(?:[-*•]\s|\d+[.)]\s)", s) or KEYCAP.match(s))


def sentences(text):
    sents = []
    for _, lines in paragraphs(text):
        for line in lines:
            if is_heading(line) or not line.strip():
                continue
            body = re.sub(r"^\s*(?:[-*•]|\d+[.)])\s+", "", line)
            for s in re.split(r"(?<=[.!?])\s+(?=[\"'“(A-Z0-9])", body):
                w = WORD.findall(s)
                if w:
                    sents.append(len(w))
    return sents


def content_words(s):
    return {w.lower().strip("'’") for w in WORD.findall(s) if len(w) >= 4 and w.lower() not in STOP}


def line_of(text, pos):
    return text.count("\n", 0, pos) + 1


def snippet(s, n=70):
    s = " ".join(s.split())
    return s if len(s) <= n else s[: n - 1] + "…"


NUM_PAIR = re.compile(r"(?<![\w.])([$\u00a3\u20ac]?\d[\d,]*(?:\.\d+)?%?)(?:[\s-]+([A-Za-z]{3,}))?")
URL_RE = re.compile(r"https?://[^\s)\]>\"']+|www\.[^\s)\]>\"']+")


def facts(raw):
    """Numbers (with the word that follows) and links in a text. Step numbers at line starts are skipped."""
    text = clean(raw)
    text = re.sub(r"(?m)^\s*(?:\d+[.)]|[0-9#*]\ufe0f?\u20e3)\s", " ", text)
    pairs = {}
    for m in NUM_PAIR.finditer(text):
        num = m.group(1).replace(",", "").lstrip("$\u00a3\u20ac").rstrip(".")
        pairs.setdefault(num, {"shown": m.group(1), "line": line_of(text, m.start()), "next": set()})
        if m.group(2):
            pairs[num]["next"].add(m.group(2).lower().rstrip("s"))
    urls = {u.rstrip(".,;:!?").rstrip("/").lower() for u in URL_RE.findall(raw)}
    return pairs, urls


def fidelity(source_raw, draft_raw):
    """Compare a rewrite with its source. Rewrites change facts quietly ('14 days' -> '14 weeks')."""
    out = []
    src, src_urls = facts(source_raw)
    new, new_urls = facts(draft_raw)
    for num, info in src.items():
        if num not in new:
            out.append(("FIX", 0, info["shown"], f"Number in the source (line {info['line']}) is missing from the draft. Restore it, or confirm the cut."))
        elif info["next"] and new[num]["next"] and not (info["next"] & new[num]["next"]):
            out.append(("FIX", new[num]["line"], f"{info['shown']} {sorted(info['next'])[0]} -> {new[num]['shown']} {sorted(new[num]['next'])[0]}",
                        "Same number, different word after it. Check the unit and what it refers to."))
    for num, info in new.items():
        if num not in src and not (len(num) == 1 and info["shown"] == num):
            out.append(("LOOK", info["line"], info["shown"], "Number not in the source. Confirm the author supplied it."))
    for u in sorted(src_urls - new_urls):
        out.append(("FIX", 0, u, "Link in the source is missing from the draft."))
    return out


# ---------------------------------------------------------------- main check

def check(raw, platform, source_raw=None):
    voice = {"allow_emoji_numerals": False, "allow_dash_separator_line": True, "avoid_em_dash": False}
    placeholders = len(PLACEHOLDER.findall(raw))
    text = clean(raw)
    lines = text.split("\n")
    words = WORD.findall(text)
    nwords = len(words)
    social = platform in ("x", "linkedin", "thread")
    findings = []

    def add(tier, rid, level, line, match, advice):
        findings.append({"tier": tier, "id": rid, "level": level, "line": line, "match": snippet(match), "advice": advice})

    def run_rules(rules, tier):
        cluster = {}
        for rid, pat, level, advice in rules:
            for m in re.finditer(pat, text, flags=re.M):
                if level == "CLUSTER":
                    cluster.setdefault(rid, (advice, []))[1].append((line_of(text, m.start()), m.group(0)))
                else:
                    add(tier, rid, level, line_of(text, m.start()), m.group(0), advice)
        for rid, (advice, hits) in cluster.items():
            min_hits, min_rate = CLUSTER_MIN[rid]
            if len(hits) >= min_hits and len(hits) / max(nwords, 1) * 1000 >= min_rate:
                add(tier, rid, "LOOK", hits[0][0], ", ".join(h[1] for h in hits[:6]), f"{len(hits)} hits. {advice}")

    if source_raw is not None:
        for level, line, match, advice in fidelity(source_raw, raw):
            add(0, "fidelity", level, line, match, advice)

    run_rules(STRUCTURE_RULES, 1)
    run_rules(PHRASE_RULES, 2)
    run_rules(HOOK_RULES, 3)

    # participial riders: one is a note, two+ is a pattern
    riders = [f for f in findings if f["id"] == "participial-rider"]
    if len(riders) >= 2:
        for f in riders:
            f["level"] = "FIX"

    paras = [(ln, ls) for ln, ls in paragraphs(text) if not all(is_heading(x) for x in ls)]
    # body paragraphs: ignore trailing hashtag-only lines when looking at how the post ends
    body = [p for p in paras if HASHTAG.sub("", " ".join(p[1])).strip()]
    nonempty = [i for i, l in enumerate(lines) if l.strip()]

    # recap section near the end (a TL;DR at the top is fine)
    if nonempty:
        cutoff = nonempty[int(len(nonempty) * 0.6)] if len(nonempty) > 3 else 0
        for i, l in enumerate(lines):
            if i >= cutoff and RECAP_LINE.match(l):
                add(1, "recap", "FIX", i + 1, l.strip(),
                    "Summary/recap stage (88% of AI posts vs 27% of human posts). End on a consequence, a next step, or your own status.")

    # how the post ends
    if len(body) >= 2:
        last_ln, last = body[-1]
        last_text = " ".join(last)
        if len(body) >= 4:
            first = " ".join(body[0][1] + (body[1][1] if len(" ".join(body[0][1]).split()) < 15 else []))
            a, b = content_words(first), content_words(last_text)
            if len(b) >= 5 and a:
                jac = len(a & b) / len(a | b)
                if jac >= 0.25:
                    add(1, "restated-close", "FIX", last_ln, last_text,
                        f"Last paragraph repeats the opening ({jac:.0%} word overlap). The strongest structural tell (77% of AI posts vs 12% of human). End somewhere new.")
        for ln, ls in body[-2:]:
            if CTA_CLOSER.search(" ".join(ls)):
                add(1, "generic-cta", "LOOK", ln, " ".join(ls),
                    "Generic engagement closer. Give readers a real next step, or ask something only they can answer, tied to a specific in the post.")
                break
        if re.match(r"(?i)\s*(?:ultimately|in the end|at the end of the day|all in all|overall),", last_text):
            add(1, "recap", "LOOK", last_ln, last_text, "Wrap-up opener on the final paragraph. Often a restated thesis in disguise.")

    # style-word density (distinct words, never a single hit)
    hits = {}
    for i, l in enumerate(lines, 1):
        for w in WORD.findall(l):
            lw = w.lower()
            if lw in STYLE_SET:
                hits.setdefault(lw, i)
    distinct = len(hits)
    rate = distinct / max(nwords, 100) * 200
    if distinct >= 2 and (rate >= 3 or distinct >= 4):
        add(2, "style-words", "FIX" if distinct >= 4 else "LOOK", min(hits.values()), ", ".join(sorted(hits)),
            f"{distinct} distinct AI-overused words ({rate:.1f} per 200 words). Swap for plain words or cut.")

    # nominalisation density (Reinhart: noun-heavy informational register)
    noms = [w for w in words if len(w) >= 7 and re.search(r"(?:tion|tions|ment|ments|ness|ity|ities|ance|ence)$", w.lower())]
    if nwords >= 120 and len(noms) / nwords * 100 > 5.5:
        add(2, "nominalisations", "LOOK", 0, ", ".join(sorted(set(n.lower() for n in noms))[:8]),
            f"{len(noms) / nwords * 100:.1f} -tion/-ment/-ness words per 100. Turn some back into verbs ('make a decision' -> 'decide').")

    # dashes inside sentences
    dash_hits = []
    for i, l in enumerate(lines, 1):
        if voice["allow_dash_separator_line"] and re.fullmatch(r"\s*[—–-]{1,3}\s*", l):
            continue
        dash_hits += [i] * len(re.findall(r"—|\s--\s|\s–\s", l))
    if dash_hits:
        per_k = len(dash_hits) / max(nwords, 1) * 1000
        where = f"{len(dash_hits)} dash(es) on lines {sorted(set(dash_hits))[:8]}"
        if voice["avoid_em_dash"]:
            add(3, "em-dash", "FIX", dash_hits[0], where, "This author doesn't use dashes inside sentences. Use a period, comma, or parentheses.")
        elif social:
            add(3, "em-dash", "LOOK", dash_hits[0], where,
                "Readers on social treat em dashes as an AI signal, whatever the models now do. Use a period, comma, or parentheses.")
        elif per_k > 5:
            add(3, "em-dash", "LOOK", dash_hits[0], f"{len(dash_hits)} dashes ({per_k:.1f}/1k words)", "Above ~5 per 1k words. Keep the ones doing real work.")

    # formatting
    bold = re.findall(r"\*\*[^*\n]+\*\*|__[^_\n]+__", text)
    if len(bold) > 3:
        add(3, "bold", "LOOK", 0, f"{len(bold)} bold spans", "Bold used as decoration. Keep at most one or two.")
    emoji_lines = [i for i, l in enumerate(lines, 1) if EMOJI.match(l.strip()) and not KEYCAP.match(l.strip())]
    if len(emoji_lines) >= 3:
        add(3, "emoji-bullets", "FIX" if social else "LOOK", emoji_lines[0], f"{len(emoji_lines)} lines start with an emoji",
            "Emoji-bulleted lists are a top reader-cited AI tell on LinkedIn/X.")
    keycaps = [i for i, l in enumerate(lines, 1) if KEYCAP.match(l.strip())]
    if keycaps and not voice["allow_emoji_numerals"]:
        add(3, "emoji-bullets", "LOOK", keycaps[0], f"{len(keycaps)} keycap-number lines", "Keycap-emoji numbering.")
    tags = HASHTAG.findall(text)
    if (social and len(tags) >= 4) or (not social and tags):
        add(3, "hashtags", "LOOK", 0, " ".join(tags[:8]), "Hashtag stuffing. 0-2 on LinkedIn, 0-1 on X, none on a blog.")
    heads = [(i, l) for i, l in enumerate(lines, 1) if is_heading(l)]
    tc = [(i, l) for i, l in heads if len(re.findall(r"\b[A-Za-z]{4,}", l)) >= 3
          and all(w[0].isupper() for w in re.findall(r"\b[A-Za-z]{4,}", l))]
    if len(tc) >= 2:
        add(3, "title-case-headings", "LOOK", tc[0][0], tc[0][1].strip(), "Title Case headings read as generated. Use sentence case.")
    inline_hdr = [i for i, l in enumerate(lines, 1) if re.match(r"\s*(?:[-*•]|\d+[.)])\s+\*\*[^*]+:\*\*", l)]
    if len(inline_hdr) >= 3:
        add(3, "inline-header-bullets", "LOOK", inline_hdr[0], lines[inline_hdr[0] - 1].strip(),
            "'- **Label:** text' bullets are a strong formatting tell. Write sentences or plain bullets.")

    # broetry
    if social and len(paras) >= 8:
        single = [p for p in paras if len(p[1]) == 1 and len(re.split(r"(?<=[.!?])\s+", p[1][0].strip())) == 1]
        avg = sum(len(WORD.findall(" ".join(p[1]))) for p in paras) / len(paras)
        if len(single) / len(paras) >= 0.75 and avg < 12:
            add(3, "broetry", "LOOK", paras[0][0], f"{len(single)}/{len(paras)} one-line paragraphs",
                "Every line its own paragraph ('broetry'). Group related sentences.")

    # personal list
    # substance and register (variance separates human from AI text better than averages)
    numbers = len(re.findall(r"[$£€]?\d[\d,.]*", text))
    years = len(re.findall(r"\b(?:19|20)\d\d\b", text))
    first_person = len(re.findall(rf"\b(?:I|I{APOS}m|I{APOS}ve|I{APOS}d|my|me|mine|we|our|us)\b", text))
    links = len(re.findall(r"URL", text))
    quotes = len(re.findall(r"[\"“][^\"”\n]{8,}[\"”]", raw))
    questions = text.count("?")
    asides = len(re.findall(r"\([^)\n]{3,}\)", text))
    if nwords >= 120 and numbers == 0 and placeholders == 0:
        add(1, "no-specifics", "FIX", 0, "0 numbers", "No numbers anywhere. Figures, dates, prices and counts are what make a post yours.")
    if nwords >= 120 and first_person == 0:
        add(1, "no-first-hand", "LOOK", 0, "0 first-person", "No first-hand voice. Fine for some blog formats; otherwise, where were YOU in this?")
    if platform == "blog" and nwords >= 300 and links == 0 and quotes == 0:
        add(1, "no-outside-material", "LOOK", 0, "0 links, 0 quotes",
            "Nothing the reader can use or check. Human posts are marked by links, templates, exact search terms and named outside voices.")
    if placeholders > MAX_PLACEHOLDERS:
        add(1, "too-many-placeholders", "LOOK", 0, f"{placeholders} [NEED] placeholders",
            f"Reads like a form. Keep at most {MAX_PLACEHOLDERS}, for author-only facts; write the rest as general advice and list it for the author to check.")

    sl = sentences(text)
    if len(sl) >= 8:
        mean = statistics.mean(sl)
        cv = statistics.pstdev(sl) / mean if mean else 0
        if cv < 0.25 and mean > 10:
            add(4, "uniform-rhythm", "LOOK", 0, f"sentence length mean {mean:.1f}, CV {cv:.2f}",
                "Sentences are all about the same length. Humans mix very short and long ones; let the content decide.")
    prose = [p for p in paras if not any(is_list_item(x) for x in p[1])]
    if len(prose) >= 5:
        counts = [len(re.split(r"(?<=[.!?])\s+", " ".join(p[1]).strip())) for p in prose]
        m = statistics.mean(counts)
        if m >= 2 and all(abs(c - m) <= 1 for c in counts):
            add(4, "uniform-paragraphs", "LOOK", prose[0][0], f"{len(prose)} paragraphs, all ~{m:.0f} sentences",
                "Paragraphs are uniform blocks. Vary them by what each one has to carry.")
    if nwords >= 200 and questions == 0 and asides == 0 and first_person == 0:
        add(4, "flat-register", "LOOK", 0, "0 questions, 0 asides, 0 first-person",
            "Even, impersonal register. Where it's true to the author: a question, an aside, a stated opinion.")

    tiers = {0: "FIDELITY TO SOURCE", 1: "STRUCTURE & SUBSTANCE", 2: "PHRASES & GRAMMAR", 3: "FORMAT & PLATFORM", 4: "RHYTHM & REGISTER (advisory)"}
    for f in findings:
        f["tier_name"] = tiers[f["tier"]]
    findings.sort(key=lambda f: (f["tier"], 0 if f["level"] == "FIX" else 1, f["line"]))
    fixes = sum(1 for f in findings if f["level"] == "FIX")
    density = (sum(2 if f["level"] == "FIX" else 1 for f in findings) / max(nwords, 1)) * 1000
    return {
        "platform": platform, "words": nwords, "sentences": len(sl),
        "stats": {"numbers": numbers, "years": years, "first_person": first_person, "links": links, "quotes": quotes,
                  "questions": questions, "asides": asides, "placeholders": placeholders},
        "tell_density_per_1k": round(density, 1), "fix_count": fixes, "look_count": len(findings) - fixes,
        "findings": findings,
    }


def render(r):
    out = [f"slopless check · {r['platform']} · {r['words']} words · {r['sentences']} sentences",
           f"{r['fix_count']} FIX, {r['look_count']} LOOK · tell density {r['tell_density_per_1k']}/1k words "
           "(for comparing drafts, not a verdict)", ""]
    tier = None
    for f in r["findings"]:
        if f["tier_name"] != tier:
            tier = f["tier_name"]
            out.append(tier)
        loc = f"L{f['line']}" if f["line"] else "  —"
        out.append(f"  {f['level']:<4} {loc:<5} [{f['id']}] “{f['match']}”")
        out.append(f"             → {f['advice']}")
    if not r["findings"]:
        out.append("No mechanical tells found.")
    s = r["stats"]
    out += ["", f"SUBSTANCE  numbers: {s['numbers']} · years: {s['years']} · first-person: {s['first_person']} · links: {s['links']} "
                f"· quotes: {s['quotes']} · questions: {s['questions']} · asides: {s['asides']} · placeholders: {s['placeholders']}",
            "", "The script can't judge: whether the material is the author's own, whether the reader gets something to use,",
            "or whether a sentence only this author could have written is in there. Walk the checklist in SKILL.md for those."]
    return "\n".join(out)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("file", help="draft file, or - for stdin")
    ap.add_argument("--platform", choices=["x", "thread", "linkedin", "blog"], default="blog")
    ap.add_argument("--source", help="original text this draft was rewritten from; checks numbers and links survived")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--strict", action="store_true", help="exit 1 if any FIX finding")
    a = ap.parse_args()
    raw = sys.stdin.read() if a.file == "-" else Path(a.file).read_text(encoding="utf-8")
    source_raw = Path(a.source).read_text(encoding="utf-8") if a.source else None
    r = check(raw, a.platform, source_raw)
    print(json.dumps(r, indent=2, ensure_ascii=False) if a.json else render(r))
    sys.exit(1 if a.strict and r["fix_count"] else 0)


if __name__ == "__main__":
    main()
