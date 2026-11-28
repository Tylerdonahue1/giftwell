import { RevealMissing, RevealView } from "@/components/reveal-view";
import { readReveal } from "@/lib/session-seal";

export const dynamic = "force-dynamic";

export default async function RevealPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const card = readReveal(decodeURIComponent(token));
  if (!card) return <RevealMissing />;
  return <RevealView card={card} />;
}
