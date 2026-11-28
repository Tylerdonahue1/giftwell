import { appOrigin, contextFromHeaders } from "@/lib/context";
import { runWithRequestState } from "@/lib/orders";
import { executeAppTool } from "@/mcp/execute";
import { requestContext } from "@/mcp/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = (await request.json()) as { name?: string; arguments?: Record<string, unknown> };
  if (!body.name) return Response.json({ error: "Missing tool name" }, { status: 400 });
  const context = contextFromHeaders(request.headers, appOrigin(request));
  const { result, snapshot } = await runWithRequestState(request.headers.get("x-giftwell-state"), () =>
    requestContext.run(context, () => executeAppTool(context, body.name!, body.arguments ?? {})),
  );
  const status = result.isError && result.structuredContent && (result.structuredContent as { error?: string }).error === "Tool is not app-visible" ? 403 : 200;
  return Response.json(result, { status, headers: { "x-giftwell-state": snapshot } });
}
