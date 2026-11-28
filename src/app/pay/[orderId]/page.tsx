import { completeCheckout } from "@/lib/flow";
import { getStore } from "@/lib/orders";
import { notFound, redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function PayHop({ params, searchParams }: { params: Promise<{ orderId: string }>; searchParams: Promise<{ session?: string }> }) {
  const { orderId } = await params;
  const query = await searchParams;
  const order = await getStore().getOrder(orderId);
  if (!order) notFound();
  async function pay() {
    "use server";
    const current = await getStore().getOrder(orderId);
    if (!current?.paymentIntentId) return;
    await completeCheckout(
      { sessionId: current.sessionId, host: current.host, now: new Date(), origin: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000" },
      orderId,
      current.paymentIntentId,
    );
    redirect(`/?host=chatgpt&paid=1`);
  }
  return (
    <main className="phone" style={{ padding: 20 }}>
      <h1>Secure checkout</h1>
      <p>This is the hop ChatGPT uses for a new customer. The order is filled in. {order.publicNumber} · ${(order.totalCents / 100).toFixed(2)}</p>
      <p>{process.env.STRIPE_SECRET_KEY ? "Stripe is configured. This demo hop still confirms the test PaymentIntent that was already created." : "No Stripe key. This confirms a demo payment and returns you to the chat."}</p>
      <form action={pay}><button className="burgundy">Pay ${(order.totalCents / 100).toFixed(2)}</button></form>
      <p className="muted">{query.session ? "" : "Opens from the ChatGPT host, then you come back."}</p>
    </main>
  );
}
