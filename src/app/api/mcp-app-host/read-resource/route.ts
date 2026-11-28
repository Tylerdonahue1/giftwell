import { readLocalResource } from "@/mcp/resources";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const { uri } = (await request.json()) as { uri?: string };
  if (!uri) return Response.json({ error: "Missing uri" }, { status: 400 });
  try {
    return Response.json(readLocalResource(uri));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Couldn't load the gift card.";
    return Response.json({ error: message }, { status: 404 });
  }
}
