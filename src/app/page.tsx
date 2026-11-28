import { ChatApp } from "@/components/chat-app";
import { NativeChat } from "@/components/native/native-chat";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ host?: string }> }) {
  const params = await searchParams;
  if (params.host === "chatgpt") return <ChatApp host="chatgpt" />;
  return <NativeChat />;
}
