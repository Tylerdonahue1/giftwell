import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { appOrigin, contextFromHeaders } from "@/lib/context";
import { withSession, withSessionCookie } from "@/lib/orders";
import { readSessionCookie } from "@/lib/session-seal";
import { createGiftwellServer, requestContext } from "@/mcp/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handle(request: Request) {
  const context = contextFromHeaders(request.headers, appOrigin(request));
  const { result, seal } = await withSession(context.sessionId, readSessionCookie(request), () =>
    requestContext.run(context, async () => {
      const server = createGiftwellServer();
      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      await server.connect(transport);
      const response = await transport.handleRequest(request);
      const body = await response.text();
      return new Response(body, { status: response.status, headers: response.headers });
    }),
  );
  return withSessionCookie(result, seal);
}

export function GET() {
  return Response.json({ name: "giftwell", transport: "streamable-http" });
}

export function POST(request: Request) {
  return handle(request);
}

export function DELETE() {
  return new Response(null, { status: 204 });
}
