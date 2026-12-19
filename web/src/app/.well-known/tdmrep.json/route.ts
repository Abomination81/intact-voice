import { siteUrl, softwarePaths } from "@/lib/seo";

/**
 * TDM Reservation Protocol (W3C TDMRep), EU DSM Directive Art. 4.
 * Text and data mining is reserved only for the software paths; the public site ("/") is open,
 * so guides, docs and research can be used in AI answers.
 */
export const dynamic = "force-static";

export function GET() {
  const policy = `${siteUrl}/legal/terms#no-scraping`;
  return Response.json(
    [
      ...softwarePaths.flatMap((p) => [p, `${p}/*`]).map((location) => ({ location, "tdm-reservation": 1, "tdm-policy": policy })),
      { location: "/", "tdm-reservation": 0 },
    ],
    { headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
