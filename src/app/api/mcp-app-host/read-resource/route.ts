import { createMCPClient, mcpAppClientCapabilities, readMCPAppResource } from "@ai-sdk/mcp";
import { appOrigin } from "@/lib/context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const { uri } = (await request.json()) as { uri?: string };
  if (!uri) return Response.json({ error: "Missing uri" }, { status: 400 });
  const origin = appOrigin(request);
  const client = await createMCPClient({
    transport: { type: "http", url: `${origin}/api/mcp`, headers: forwardHeaders(request) },
    capabilities: mcpAppClientCapabilities,
    protocolVersionDiscovery: false,
    clientName: "giftwell-web",
  });
  try {
    return Response.json(await readMCPAppResource({ client, uri }));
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
