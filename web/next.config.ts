import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // Hide the Next.js "N" dev badge in local previews (never shown in production).
  devIndicators: false,
  // Pin the workspace root to the repo (npm workspaces: contract, engine, web). A package-lock.json in the home
  // folder otherwise confuses Turbopack, and the root must contain node_modules and the linked `contract` package.
  turbopack: { root: path.resolve(__dirname, "..") },
  // The shared API contract ships TypeScript source.
  transpilePackages: ["contract"],
  // The engine's CORS allows both http://127.0.0.1:3411 and http://localhost:3411; let the dev server serve both.
  allowedDevOrigins: ["127.0.0.1"],
  // The software (not the public site) is noindexed and reserved from text and data mining.
  // Public pages stay open to search engines and AI crawlers; see src/app/robots.ts and src/lib/seo.ts
  // (`softwarePaths`, which this list must match; config can't import from src).
  // 2026-10 redesign: 15 marketing pages became 9. Old addresses redirect permanently so links and rankings carry over.
  async redirects() {
    return [
      { source: "/rewrite", destination: "/product", permanent: true },
      { source: "/detect", destination: "/product#detect", permanent: true },
      { source: "/api", destination: "/developers", permanent: true },
      { source: "/research", destination: "/guides/research", permanent: true },
      { source: "/writing-guide", destination: "/guides/writing-guide", permanent: true },
      { source: "/contact", destination: "/about#contact", permanent: true },
    ];
  },
  async headers() {
    const software = ["/dashboard", "/app", "/account", "/auth", "/reset-password", "/forgot-password", "/dev"];
    const lock = [
      { key: "X-Robots-Tag", value: "noindex, nofollow, noai, noimageai" },
      { key: "tdm-reservation", value: "1" },
    ];
    // Baseline security headers for every route. No Content-Security-Policy yet: the consent-gated analytics and
    // advertising tags and the auth/database provider's endpoints would each need allowances we haven't verified,
    // and a wrong CSP silently breaks sign-in and measurement. Add one once those origins are pinned down.
    const security = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      { key: "X-Frame-Options", value: "DENY" },
    ];
    return [
      { source: "/:path*", headers: security },
      ...software.flatMap((p) => [{ source: p, headers: lock }, { source: `${p}/:path*`, headers: lock }]),
      // Later entries win for the same key: the callback URL carries one-time tokens, so it sends no referrer at all.
      { source: "/auth/callback", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
    ];
  },
};

export default nextConfig;
