import { appOrigin } from "@/lib/context";
import { APP_VISIBLE_TOOLS } from "@/mcp/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = (await request.json()) as { name?: string; arguments?: Record<string, unknown> };
  if (!body.name) return Response.json({ error: "Missing tool name" }, { status: 400 });
  if (!APP_VISIBLE_TOOLS.has(body.name)) return Response.json({ error: "Tool is not app-visible" }, { status: 403 });
  const origin = appOrigin(request);
  const headers = forwardHeaders(request);
  const response = await fetch(`${origin}/api/mcp`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: body.name, arguments: body.arguments ?? {} },
    }),
  });
  const payload = (await response.json()) as { result?: unknown; error?: { message?: string } };
  if (!response.ok || payload.error) {
    return Response.json({ error: payload.error?.message ?? "Tool call failed" }, { status: response.ok ? 400 : response.status });
  }
  const snapshot = response.headers.get("x-giftwell-state");
  return Response.json(payload.result, { headers: snapshot ? { "x-giftwell-state": snapshot } : {} });
}

function forwardHeaders(request: Request): Record<string, string> {
  const state = request.headers.get("x-giftwell-state");
  return {
    "x-giftwell-session": request.headers.get("x-giftwell-session") ?? "anon",
    "x-giftwell-host": request.headers.get("x-giftwell-host") ?? "web",
    ...(state ? { "x-giftwell-state": state } : {}),
  };
}
