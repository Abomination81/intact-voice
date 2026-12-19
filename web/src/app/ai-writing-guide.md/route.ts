import { guideMarkdown } from "@/lib/writingGuide";

/** Plain-markdown instructions for an AI assistant ("give your AI this link"). */
export const dynamic = "force-static";

export function GET() {
  return new Response(guideMarkdown(), {
    headers: { "content-type": "text/markdown; charset=utf-8", "cache-control": "public, max-age=3600" },
  });
}
