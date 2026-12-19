import { agentFullReference } from "@/lib/agent-reference";

/** /llms-full.txt: the complete API reference as plain Markdown for AI agents, generated from the response schemas. */
export const dynamic = "force-static";

export function GET() {
  return new Response(agentFullReference(), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
