import { createMCPClient, mcpAppClientCapabilities, splitMCPAppTools } from "@ai-sdk/mcp";
import { openai } from "@ai-sdk/openai";
import { convertToModelMessages, createUIMessageStream, createUIMessageStreamResponse, stepCountIs, streamText, toUIMessageStream, type UIMessage } from "ai";
import { scriptedTurn } from "@/concierge/script";
import { appOrigin, contextFromHeaders } from "@/lib/context";
import { runWithRequestState } from "@/lib/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SYSTEM = `You are Giftwell, a gift concierge inside a chat. Ask one question at a time, in this order: who the gift is for, a memory, what they love, the arrival deadline, then budget. Then call save_recipient_profile and suggest_gifts. When the giver chooses a card, call get_product_options. When they want words, call draft_messages. When they ask for status, call get_order_status. Never invent a price, a tax amount, or an arrival date. Never tell the giver to leave the chat. Songs are not sold when the host is ChatGPT. Checkout, proof approval, and payment are done by the widgets, not by you.`;

export async function POST(request: Request) {
  const body = (await request.json()) as { messages?: UIMessage[] };
  const messages = body.messages ?? [];
  const context = contextFromHeaders(request.headers, appOrigin(request));
  if (modelEnabled()) return modelResponse(request, messages, context.origin);
  return scriptedResponse(request, messages, context);
}

function modelEnabled(): boolean {
  return Boolean(process.env.AI_GATEWAY_API_KEY || process.env.OPENAI_API_KEY);
}

async function scriptedResponse(request: Request, messages: UIMessage[], context: ReturnType<typeof contextFromHeaders>) {
  const { result: turn, snapshot } = await runWithRequestState(request.headers.get("x-giftwell-state"), async () => {
    const history = messages.filter((message) => message.role === "user").map(textOf);
    return scriptedTurn(history, context);
  });
  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      writer.write({ type: "start" });
      writer.write({ type: "text-start", id: "text" });
      writer.write({ type: "text-delta", id: "text", delta: turn.text });
      writer.write({ type: "text-end", id: "text" });
      if (turn.choices?.length) {
        writer.write({ type: "data-suggestions", id: "choices", data: { choices: turn.choices } });
      }
      if (turn.tool) {
        const toolCallId = crypto.randomUUID();
        const toolMetadata = {
          app: { resourceUri: turn.tool.resourceUri, mimeType: "text/html;profile=mcp-app" },
        };
        writer.write({
          type: "tool-input-available",
          toolCallId,
          toolName: turn.tool.name,
          input: turn.tool.input,
          dynamic: true,
          toolMetadata,
        });
        writer.write({
          type: "tool-output-available",
          toolCallId,
          output: {
            content: [{ type: "text", text: turn.text }],
            structuredContent: turn.tool.output,
          },
          dynamic: true,
          toolMetadata,
        });
      }
      writer.write({ type: "finish", finishReason: "stop" });
    },
  });
  return createUIMessageStreamResponse({
    stream,
    headers: { "x-giftwell-state": snapshot },
  });
}

async function modelResponse(request: Request, messages: UIMessage[], origin: string) {
  const client = await createMCPClient({
    transport: {
      type: "http",
      url: `${origin}/api/mcp`,
      headers: {
        "x-giftwell-session": request.headers.get("x-giftwell-session") ?? "anon",
        "x-giftwell-host": request.headers.get("x-giftwell-host") ?? "web",
      },
    },
    capabilities: mcpAppClientCapabilities,
    protocolVersionDiscovery: false,
    clientName: "giftwell-web",
  });
  try {
    const definitions = await client.listTools();
    const { modelVisible } = splitMCPAppTools(definitions);
    const tools = client.toolsFromDefinitions(modelVisible);
    const model = process.env.OPENAI_API_KEY && !process.env.AI_GATEWAY_API_KEY
      ? openai(process.env.AI_MODEL || "gpt-4.1")
      : (process.env.AI_MODEL || "openai/gpt-5.4");
    const result = streamText({
      model,
      system: SYSTEM,
      messages: await convertToModelMessages(messages),
      tools,
      stopWhen: stepCountIs(6),
    });
    return createUIMessageStreamResponse({
      stream: toUIMessageStream({ stream: result.stream, onEnd: async () => { await client.close(); } }),
    });
  } catch (error) {
    await client.close();
    throw error;
  }
}

function textOf(message: UIMessage): string {
  return message.parts
    .filter((part) => part.type === "text")
    .map((part) => ("text" in part ? part.text : ""))
    .join("\n");
}
