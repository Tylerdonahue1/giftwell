import { createMCPClient, mcpAppClientCapabilities } from "@ai-sdk/mcp";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createGiftwellServer } from "@/mcp/server";

export async function connectInProcess() {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createGiftwellServer();
  await server.connect(serverTransport);
  const client = await createMCPClient({
    transport: clientTransport,
    capabilities: mcpAppClientCapabilities,
    protocolVersionDiscovery: false,
    clientName: "giftwell-web",
  });
  return {
    client,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}
