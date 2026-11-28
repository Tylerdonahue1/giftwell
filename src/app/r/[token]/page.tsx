import { RevealView } from "@/components/reveal-view";

export const dynamic = "force-dynamic";

export default async function RevealPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <RevealView token={token} />;
}