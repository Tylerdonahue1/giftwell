import { createMCPClient, mcpAppClientCapabilities, splitMCPAppTools } from "@ai-sdk/mcp";
import { appOrigin } from "@/lib/context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = (await request.json()) as { name?: string; arguments?: Record<string, unknown> };
  if (!body.name) return Response.json({ error: "Missing tool name" }, { status: 400 });
  const origin = appOrigin(request);
  const client = await createMCPClient({
    transport: { type: "http", url: `${origin}/api/mcp`, headers: forwardHeaders(request) },
    capabilities: mcpAppClientCapabilities,
    protocolVersionDiscovery: false,
    clientName: "giftwell-web",
  });
  try {
    const definitions = await client.listTools();
    const { appVisible } = splitMCPAppTools(definitions);
    const allowed = appVisible.tools.some((tool) => tool.name === body.name);
    if (!allowed) return Response.json({ error: "Tool is not app-visible" }, { status: 403 });
    return Response.json(await client.callTool({ name: body.name, arguments: body.arguments ?? {} }));
  } finally {
    await client.close();
  }
}

function forwardHeaders(request: Request): Record<string, string> {
  return {
    "x-giftwell-session": request.headers.get("x-giftwell-session") ?? "anon",
    "x-giftwell-host": request.headers.get("x-giftwell-host") ?? "web",
  };
}
