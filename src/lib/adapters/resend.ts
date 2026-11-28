export function resendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

export async function sendEmail(input: { to: string; subject: string; html: string }): Promise<{ mode: "resend" | "stub" }> {
  const key = process.env.RESEND_API_KEY;
  if (!key || !input.to.includes("@")) return { mode: "stub" };
  const from = process.env.RESEND_FROM ?? "Giftwell <gifts@giftwell.com>";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to: input.to, subject: input.subject, html: input.html }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Resend returned ${response.status}: ${detail.slice(0, 180)}`);
  }
  return { mode: "resend" };
}
