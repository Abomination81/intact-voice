/**
 * Plain-word swaps toward a 9th-grade reading level. Only swaps that keep the meaning in ordinary
 * business prose; anything context-dependent is left to the Luna reshape pass. Case is preserved.
 */

// [above-grade form(s), plain replacement]. Verb entries list their inflections explicitly.
const PAIRS: [string, string][] = [
  ["utilize", "use"], ["utilizes", "uses"], ["utilized", "used"], ["utilizing", "using"], ["utilization", "use"],
  ["leverage", "use"], ["leverages", "uses"], ["leveraged", "used"], ["leveraging", "using"],
  ["facilitate", "help"], ["facilitates", "helps"], ["facilitated", "helped"], ["facilitating", "helping"],
  ["commence", "start"], ["commences", "starts"], ["commenced", "started"], ["commencing", "starting"],
  ["endeavor", "try"], ["endeavour", "try"], ["endeavors", "efforts"],
  ["demonstrate", "show"], ["demonstrates", "shows"], ["demonstrated", "showed"], ["demonstrating", "showing"],
  ["underscore", "show"], ["underscores", "shows"], ["underscored", "showed"], ["underscoring", "showing"],
  ["showcase", "show"], ["showcases", "shows"], ["showcased", "showed"], ["showcasing", "showing"],
  ["enhance", "improve"], ["enhances", "improves"], ["enhanced", "improved"], ["enhancing", "improving"],
  ["optimize", "improve"], ["optimizes", "improves"], ["optimized", "improved"], ["optimizing", "improving"],
  ["streamline", "simplify"], ["streamlines", "simplifies"], ["streamlined", "simplified"], ["streamlining", "simplifying"],
  ["foster", "build"], ["fosters", "builds"], ["fostered", "built"], ["fostering", "building"],
  ["bolster", "boost"], ["bolsters", "boosts"], ["bolstered", "boosted"],
  ["empower", "help"], ["empowers", "helps"], ["empowered", "helped"], ["empowering", "helping"],
  ["ascertain", "find out"], ["ascertained", "found out"],
  ["purchase", "buy"], ["purchases", "buys"], ["purchased", "bought"], ["purchasing", "buying"],
  ["assist", "help"], ["assists", "helps"], ["assisted", "helped"], ["assisting", "helping"], ["assistance", "help"],
  ["obtain", "get"], ["obtains", "gets"], ["obtained", "got"], ["obtaining", "getting"],
  ["numerous", "many"], ["myriad", "many"], ["plethora", "lots"], ["individuals", "people"],
  ["approximately", "about"], ["subsequently", "later"], ["additionally", "also"], ["furthermore", "also"], ["moreover", "also"],
  ["consequently", "so"], ["nevertheless", "still"], ["nonetheless", "still"], ["therefore", "so"],
  ["comprehensive", "full"], ["crucial", "key"], ["pivotal", "key"], ["paramount", "most important"], ["robust", "strong"],
  ["seamless", "smooth"], ["seamlessly", "smoothly"], ["innovative", "new"], ["cutting-edge", "new"], ["meticulous", "careful"],
  ["meticulously", "carefully"], ["intricate", "complex"], ["commendable", "good"], ["invaluable", "very useful"], ["vibrant", "lively"],
  ["holistic", "whole"], ["transformative", "big"], ["realm", "area"], ["tapestry", "mix"], ["prior to", "before"],
  ["in order to", "to"], ["with regard to", "about"], ["a multitude of", "many"], ["at this point in time", "now"],
  ["due to the fact that", "because"], ["in the event that", "if"], ["for the purpose of", "to"], ["delve into", "dig into"],
  ["delves into", "digs into"], ["delving into", "digging into"], ["embark on", "start"], ["embarking on", "starting"],
  ["a testament to", "proof of"], ["sufficient", "enough"], ["insufficient", "not enough"], ["regarding", "about"],
];

const MAP = new Map(PAIRS.map(([a, b]) => [a.toLowerCase(), b]));
const PATTERN = new RegExp("\\b(" + [...MAP.keys()].sort((a, b) => b.length - a.length).map((k) => k.replace(/[-]/g, "\\-").replace(/ /g, "\\s+")).join("|") + ")\\b", "gi");

function matchCase(src: string, repl: string): string {
  if (src === src.toUpperCase() && /[A-Z]/.test(src)) return repl.toUpperCase();
  if (src[0] === src[0].toUpperCase()) return repl[0].toUpperCase() + repl.slice(1);
  return repl;
}

export function plainWords(text: string): { text: string; swaps: { from: string; to: string }[] } {
  const swaps: { from: string; to: string }[] = [];
  const out = text.replace(PATTERN, (m) => {
    const repl = MAP.get(m.toLowerCase().replace(/\s+/g, " "));
    if (!repl) return m;
    const to = matchCase(m, repl);
    swaps.push({ from: m, to });
    return to;
  });
  return { text: out, swaps };
}
