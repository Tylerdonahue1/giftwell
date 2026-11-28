import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { appOrigin, contextFromHeaders } from "@/lib/context";
import { rememberResponseState, runWithRequestState } from "@/lib/orders";
import { createGiftwellServer, requestContext } from "@/mcp/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handle(request: Request) {
  const context = contextFromHeaders(request.headers, appOrigin(request));
  const { result, snapshot } = await runWithRequestState(request.headers.get("x-giftwell-state"), () =>
    requestContext.run(context, async () => {
      const server = createGiftwellServer();
      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      await server.connect(transport);
      return transport.handleRequest(request);
    }),
  );
  return rememberResponseState(result, snapshot);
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
