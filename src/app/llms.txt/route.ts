import { llmsIndex, textResponse } from "@/lib/llms";

// Not built in advance: a paused database must not fail a deploy.
export const dynamic = "force-dynamic";

// GET: the site described in Markdown for AI assistants. See lib/llms.ts.
export async function GET() {
  return textResponse(await llmsIndex());
}
