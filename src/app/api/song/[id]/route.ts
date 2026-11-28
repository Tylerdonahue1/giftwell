import { composeSong, demoToneWav } from "@/lib/adapters/elevenlabs";
import { getStore } from "@/lib/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const cache = new Map<string, Buffer>();

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const order = await getStore().getOrder(id);
  if (!order) return new Response("Song not found", { status: 404 });
  const cached = cache.get(id);
  if (cached) return audio(cached, cached.slice(0, 4).toString() === "RIFF" ? "audio/wav" : "audio/mpeg");
  if (process.env.ELEVENLABS_API_KEY) {
    const song = await composeSong(order.lyrics || order.personalization.cardMessage || "A warm birthday song");
    if (song.audio) {
      cache.set(id, song.audio);
      return audio(song.audio, "audio/mpeg");
    }
  }
  const tone = demoToneWav();
  cache.set(id, tone);
  return audio(tone, "audio/wav");
}

function audio(body: Buffer, type: string) {
  return new Response(new Uint8Array(body), { headers: { "Content-Type": type, "Cache-Control": "no-store" } });
}
