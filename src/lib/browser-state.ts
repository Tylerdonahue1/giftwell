export function giftwellHeaders(sessionId: string, host: string): Record<string, string> {
  return {
    "x-giftwell-session": sessionId,
    "x-giftwell-host": host,
  };
}
