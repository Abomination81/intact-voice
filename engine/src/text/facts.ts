/**
 * Fast, deterministic fact checks with character positions: numbers (with real measurement units), links, dates,
 * protected names and preserve strings. Used to filter humanizer candidates and to build fidelity.checks.
 * Luna's material review is the semantic judge; this layer only catches value and unit drift cheaply.
 *
 * A number's unit is recorded only when the next word is a real measurement unit, so "$182 for" and "9 peppers"
 * carry no unit, while "14 days" vs "14 weeks" is a changed fact (same value, different time unit).
 */
const NUM_WORDS: Record<string, string> = Object.fromEntries(
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty"
    .split(" ").map((w, i) => [w, String(i)]),
);
Object.assign(NUM_WORDS, { thirty: "30", forty: "40", fifty: "50", sixty: "60", seventy: "70", eighty: "80", ninety: "90", hundred: "100", thousand: "1000", dozen: "12" });
const ORDINAL_WORDS: Record<string, string> = Object.fromEntries("first second third fourth fifth sixth seventh eighth ninth tenth".split(" ").map((w, i) => [w, String(i + 1)]));

/** Measurement units: surface form -> canonical name. */
const UNITS: Record<string, string> = {};
const unit = (canon: string, ...forms: string[]) => forms.forEach((f) => (UNITS[f] = canon));
unit("second", "second", "seconds", "sec", "secs", "s");
unit("minute", "minute", "minutes", "min", "mins");
unit("hour", "hour", "hours", "hr", "hrs", "h");
unit("day", "day", "days");
unit("week", "week", "weeks", "wk", "wks");
unit("month", "month", "months", "mo", "mos");
unit("year", "year", "years", "yr", "yrs");
unit("inch", "inch", "inches", "in", "\"", "″");
unit("foot", "foot", "feet", "ft", "'", "′");
unit("yard", "yard", "yards", "yd", "yds");
unit("mile", "mile", "miles", "mi");
unit("meter", "meter", "meters", "metre", "metres", "m");
unit("centimeter", "cm", "centimeter", "centimeters");
unit("kilometer", "km", "kilometer", "kilometers");
unit("pound", "pound", "pounds", "lb", "lbs");
unit("ounce", "ounce", "ounces", "oz");
unit("kilogram", "kg", "kilogram", "kilograms", "kilo", "kilos");
unit("gram", "g", "gram", "grams");
unit("percent", "%", "percent", "pct", "per cent");
unit("usd", "$", "dollar", "dollars", "bucks", "usd");
unit("cent", "cent", "cents");
unit("gb", "gb", "gigabyte", "gigabytes");
unit("mb", "mb", "megabyte", "megabytes");

const NUM = /(?<![A-Za-wyz0-9_.])(?:([$€£])\s?)?(\d[\d,]*(?:\.\d+)?)(\s?[kK]\b|\s?(?:st|nd|rd|th)\b)?(%)?/g;
const LINK = /(?:https?:\/\/|www\.)[^\s<>"')\]]+|\b[\w-]+(?:\.[\w-]+)*\.(?:com|org|net|io|ai|co|app|dev)(?:\/[^\s<>"')\]]*)?/gi;
const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";
const MONTH = new RegExp(`\\b(${MONTHS})(?:\\s+(\\d{1,2})(?:st|nd|rd|th)?)?(?:,?\\s+(?:of\\s+)?(\\d{4}))?\\b`, "g");

export type Fact = { type: "number_unit" | "link" | "date" | "name" | "preserve"; value: string; unit: string; text: string; start: number; end: number };

export function canonicalNumber(raw: string): string {
  let s = raw.replace(/[$€£\s,]/g, "").replace(/%$/, "").replace(/(st|nd|rd|th)$/, "");
  if (/[kK]$/.test(s)) s = String(Math.round(parseFloat(s) * 1000));
  return s.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
}

function unitAt(text: string, end: number): { unit: string; len: number } {
  const rest = text.slice(end, end + 16);
  const sym = /^\s?(["″'′%])/.exec(rest);
  if (sym) return { unit: UNITS[sym[1]], len: sym[0].length };
  const m = /^\s?-?\s?([A-Za-z]+)\b/.exec(rest);
  if (m && UNITS[m[1].toLowerCase()] && !(m[1].length === 1 && /[smhg]/i.test(m[1]) && /^\s/.test(rest))) return { unit: UNITS[m[1].toLowerCase()], len: m[0].length };
  return { unit: "", len: 0 };
}

/** Normalise forms that state the same quantity differently: 4x8 -> 4 by 8. */
const prep = (t: string) => t.replace(/(\d)(['′"″]?)\s*[xX×]\s*(?=\d)/g, (m) => m.replace(/[xX×]/, " ")); // 4x8 / 4'x8' -> two numbers, same length

export function extractFacts(input: string, extra: { names?: string[]; preserve?: string[] } = {}): Fact[] {
  const text = prep(input);
  const facts: Fact[] = [];
  const taken: [number, number][] = [];
  const free = (a: number, b: number) => !taken.some(([x, y]) => a < y && b > x);
  for (const m of text.matchAll(LINK)) {
    const t = m[0].replace(/[.,;:!?]+$/, "");
    taken.push([m.index!, m.index! + t.length]);
    facts.push({ type: "link", value: t.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, ""), unit: "", text: input.slice(m.index!, m.index! + t.length), start: m.index!, end: m.index! + t.length });
  }
  for (const m of text.matchAll(MONTH)) {
    taken.push([m.index!, m.index! + m[0].length]);
    facts.push({ type: "date", value: [m[1].toLowerCase(), m[2] ?? "", m[3] ?? ""].join("|"), unit: "", text: m[0], start: m.index!, end: m.index! + m[0].length });
  }
  for (const m of text.matchAll(NUM)) {
    const start = m.index!;
    let end = start + m[0].length;
    if (!free(start, end)) continue;
    const [, cur, digits, suffix, pct] = m;
    if (/^\d$/.test(digits) && !cur && /^[.)]\s/.test(text.slice(end, end + 2)) && (start === 0 || text[start - 1] === "\n")) continue; // list step numbers
    let u = cur ? "usd" : pct ? "percent" : suffix && /st|nd|rd|th/.test(suffix) ? "ordinal" : "";
    if (!u) { const after = unitAt(text, end); if (after.unit) { u = after.unit; end += after.len; } }
    else if (u === "usd") { const after = unitAt(text, end); if (after.unit === "usd") end += after.len; }
    facts.push({ type: "number_unit", value: canonicalNumber(digits + (suffix && /k/i.test(suffix) ? "k" : "")), unit: u, text: input.slice(start, end).trim(), start, end });
  }
  const wordRe = new RegExp("\\b(" + [...Object.keys(NUM_WORDS), ...Object.keys(ORDINAL_WORDS)].join("|") + ")\\b", "gi");
  for (const m of text.matchAll(wordRe)) {
    const w = m[0].toLowerCase();
    const start = m.index!;
    let end = start + m[0].length;
    if (ORDINAL_WORDS[w]) {
      if (w === "second" && !/^\s+[a-z]/.test(text.slice(end, end + 3))) continue;
      facts.push({ type: "number_unit", value: ORDINAL_WORDS[w], unit: "ordinal", text: m[0], start, end });
      continue;
    }
    if (w === "one") continue; // "one" is too often a pronoun
    const after = unitAt(text, end);
    if (!after.unit && !/^\s+[a-z]/.test(text.slice(end, end + 3))) continue;
    if (after.unit) end += after.len;
    facts.push({ type: "number_unit", value: NUM_WORDS[w], unit: after.unit, text: input.slice(start, end), start, end });
  }
  for (const name of extra.names ?? []) {
    const at = input.indexOf(name);
    if (at >= 0) facts.push({ type: "name", value: name, unit: "", text: name, start: at, end: at + name.length });
  }
  for (const p of extra.preserve ?? []) {
    const at = input.indexOf(p);
    facts.push({ type: "preserve", value: p, unit: "", text: p, start: at, end: at >= 0 ? at + p.length : -1 });
  }
  return facts.sort((a, b) => a.start - b.start);
}

export type FactCheck = { type: Fact["type"]; source: string; output: string | null; ok: boolean; source_span?: { start: number; end: number }; output_span?: { start: number; end: number } };

function sameDate(a: string, b: string) {
  const [ma, da, ya] = a.split("|"), [mb, db, yb] = b.split("|");
  return ma === mb && (!da || !db || da === db) && (!ya || !yb || ya === yb);
}

export function compareFacts(source: string, output: string, extra: { names?: string[]; preserve?: string[] } = {}) {
  const src = extractFacts(source, extra), out = extractFacts(output, extra);
  const checks: FactCheck[] = [];
  const used = new Set<number>();
  const span = (f: Fact) => ({ start: f.start, end: f.end });
  for (const f of src) {
    if (f.type === "preserve" && f.start < 0) continue;
    let j = -1;
    if (f.type === "number_unit") {
      // exact unit first, then same value with no unit on one side (lenient), never a different real unit
      j = out.findIndex((o, i) => !used.has(i) && o.type === "number_unit" && o.value === f.value && o.unit === f.unit);
      if (j < 0) j = out.findIndex((o, i) => !used.has(i) && o.type === "number_unit" && o.value === f.value && (!o.unit || !f.unit || o.unit === "usd" || f.unit === "usd"));
    } else if (f.type === "date") {
      j = out.findIndex((o, i) => !used.has(i) && o.type === "date" && sameDate(f.value, o.value));
    } else {
      j = out.findIndex((o, i) => !used.has(i) && o.type === f.type && o.value === f.value);
    }
    // A value repeated in the source only has to survive once: "three beds ... all three beds" -> "3 beds ... all of them".
    if (j < 0) j = out.findIndex((o) => o.type === f.type && o.value === f.value && (f.type !== "number_unit" || o.unit === f.unit || !o.unit || !f.unit) && src.filter((x) => x.type === f.type && x.value === f.value).length > 1);
    if (j >= 0) {
      used.add(j);
      checks.push({ type: f.type, source: f.text, output: out[j].text, ok: true, source_span: span(f), output_span: span(out[j]) });
    } else {
      const changed = f.type === "number_unit" ? out.find((o) => o.type === "number_unit" && o.value === f.value) : undefined;
      checks.push({ type: f.type, source: f.text, output: changed?.text ?? null, ok: false, source_span: span(f), ...(changed ? { output_span: span(changed) } : {}) });
    }
  }
  const srcValues = new Set(src.filter((f) => f.type === "number_unit").map((f) => f.value));
  const added = out.filter((o, i) => !used.has(i) && o.type === "number_unit" && !srcValues.has(o.value) && o.value !== "1");
  return { checks, added, ok: checks.every((c) => c.ok) && added.length === 0 };
}
