import { ChatApp } from "@/components/chat-app";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ host?: string }> }) {
  const params = await searchParams;
  const host = params.host === "chatgpt" ? "chatgpt" : "web";
  return <ChatApp host={host} />;
}
