/** Deterministic demo data for the dashboard and charts. Every view using it shows a "demo data" label. */
function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}
const r = rng(42);
const day = (i: number) => {
  const d = new Date(Date.UTC(2026, 8, 6 + i));
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
};

export const usageDays = Array.from({ length: 30 }, (_, i) => {
  const trend = 160_000 + i * 6_500;
  const weekend = [5, 6].includes((i + 2) % 7) ? 0.55 : 1;
  const rewrite = Math.round(trend * weekend * (0.85 + r() * 0.3));
  const detect = Math.round(rewrite * (0.42 + r() * 0.15));
  return { date: day(i), rewrite, detect, requests: Math.round((rewrite + detect) / 230), p50: Math.round(28_000 + r() * 14_000), errors: Math.round(r() * 6) };
});

export const plan = { name: "Scale", monthlyWords: 6_000_000, used: usageDays.reduce((s, d) => s + d.rewrite + d.detect, 0), prepaid: 250_000, renews: "Oct 22, 2026", price: 499 };

export const apiKeys = [
  { id: "key_live_7Hq2", name: "Production — CMS", prefix: "sk_live_7Hq2", created: "Aug 14, 2026", lastUsed: "2 min ago", words30d: 3_812_400, limit: "120 req/min", status: "active" },
  { id: "key_live_9mWx", name: "Content pipeline", prefix: "sk_live_9mWx", created: "Sep 2, 2026", lastUsed: "1 hr ago", words30d: 1_204_850, limit: "60 req/min", status: "active" },
  { id: "key_test_3pLa", name: "Staging", prefix: "sk_test_3pLa", created: "Sep 20, 2026", lastUsed: "Yesterday", words30d: 88_120, limit: "30 req/min", status: "active" },
  { id: "key_live_0aZr", name: "Old WordPress plugin", prefix: "sk_live_0aZr", created: "Jun 1, 2026", lastUsed: "34 days ago", words30d: 0, limit: "60 req/min", status: "revoked" },
];

const endpointsMix = ["POST /v1/rewrite", "POST /v1/detect", "POST /v1/rewrite", "POST /v1/detect", "GET /v1/usage", "POST /v1/voices"];
export const requestLog = Array.from({ length: 24 }, (_, i) => {
  const ep = endpointsMix[Math.floor(r() * endpointsMix.length)];
  const status = r() < 0.06 ? (r() < 0.5 ? 422 : 429) : 200;
  return {
    id: `req_01JD${(4000 + i * 37).toString(36).toUpperCase()}`,
    time: `10:${String(59 - i * 2).padStart(2, "0")}:${String(Math.floor(r() * 60)).padStart(2, "0")}`,
    endpoint: ep, status, key: apiKeys[Math.floor(r() * 3)].prefix,
    words: ep.includes("usage") ? 0 : Math.round(200 + r() * 2400),
    latency: Math.round(ep.includes("detect") ? 180 + r() * 300 : ep.includes("rewrite") ? 18_000 + r() * 42_000 : 40 + r() * 360),
    fidelity: ep.includes("rewrite") ? (status === 422 ? "fail" : "pass") : "—",
  };
});

export const invoices = [
  { id: "INV-2026-0010", date: "Oct 22, 2026", amount: 499, status: "Upcoming" },
  { id: "INV-2026-0009", date: "Sep 22, 2026", amount: 548.4, status: "Paid" },
  { id: "INV-2026-0008", date: "Aug 22, 2026", amount: 499, status: "Paid" },
  { id: "INV-2026-0007", date: "Jul 22, 2026", amount: 199, status: "Paid" },
];

export const voices = [
  { id: "voice_8f2k1x", name: "Founder voice", samples: 6, words: 4210, baseline: 0.19, platforms: ["x", "blog"], updated: "Oct 2" },
  { id: "voice_2m9qa7", name: "Support team", samples: 12, words: 9380, baseline: 0.24, platforms: ["email"], updated: "Sep 28" },
  { id: "voice_5c1pz0", name: "Newsletter", samples: 4, words: 3020, baseline: 0.21, platforms: ["blog", "linkedin"], updated: "Sep 15" },
];
