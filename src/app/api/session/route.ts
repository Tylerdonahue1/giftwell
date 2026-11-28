import { clearSessionCookieHeader } from "@/lib/session-seal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function DELETE() {
  return new Response(null, { status: 204, headers: { "Set-Cookie": clearSessionCookieHeader() } });
}
