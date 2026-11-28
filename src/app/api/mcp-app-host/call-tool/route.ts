import { appOrigin, contextFromHeaders } from "@/lib/context";
import { withSession, withSessionCookie } from "@/lib/orders";
import { readSessionCookie } from "@/lib/session-seal";
import { executeAppTool } from "@/mcp/execute";
import { requestContext } from "@/mcp/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = (await request.json()) as { name?: string; arguments?: Record<string, unknown> };
  if (!body.name) return Response.json({ error: "Missing tool name" }, { status: 400 });
  const context = contextFromHeaders(request.headers, appOrigin(request));
  try {
    const { result, seal } = await withSession(context.sessionId, readSessionCookie(request), () =>
      requestContext.run(context, () => executeAppTool(context, body.name!, body.arguments ?? {})),
    );
    const status = result.isError && (result.structuredContent as { error?: string } | undefined)?.error === "Tool is not app-visible" ? 403 : 200;
    return withSessionCookie(Response.json(result, { status }), seal);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Giftwell couldn't finish that.";
    return Response.json({ error: message }, { status: 500 });
  }
}
