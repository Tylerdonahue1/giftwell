"use client";

import { useEffect, useState } from "react";
import { giftwellHeaders } from "@/lib/browser-state";
import type { Order } from "@/lib/orders/types";

export function OpsConsole({ orders }: { orders: Order[] }) {
  const [secret, setSecret] = useState("");
  const [message, setMessage] = useState("");
  const [rows, setRows] = useState(orders);

  useEffect(() => {
    const sessionId = window.localStorage.getItem("giftwell-session") || "";
    fetch("/api/ops", { headers: giftwellHeaders(sessionId, "web") })
      .then((response) => response.json())
      .then((body: { orders?: Order[]; error?: string }) => {
        if (body.orders) setRows(body.orders);
        if (body.error) setMessage(body.error);
      })
      .catch(() => setMessage("Couldn't load orders."));
  }, []);

  async function act(action: string, orderId: string) {
    setMessage("");
    const sessionId = window.localStorage.getItem("giftwell-session") || "";
    const response = await fetch("/api/ops", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-ops-secret": secret, ...giftwellHeaders(sessionId, "web") },
      body: JSON.stringify({ action, orderId, name: "Week 1 reviewer" }),
    });
    const body = await response.json();
    if (!response.ok) {
      setMessage(body.error || "That didn't work.");
      return;
    }
    setRows((current) => current.map((order) => (order.id === orderId ? body.order : order)));
    setMessage(`${body.order.publicNumber} is now ${body.order.status}.`);
  }

  const waiting = rows.filter((order) => order.status === "awaiting_approval");
  return (
    <main style={{ maxWidth: 880, margin: "0 auto", padding: 24, fontFamily: "Inter, sans-serif" }}>
      <h1>Giftwell ops</h1>
      <p>A person approves here. Supplier submission runs only after payment and this approval.</p>
      <label>Ops secret, if you set OPS_SECRET <input value={secret} onChange={(event) => setSecret(event.target.value)} /></label>
      {message ? <p>{message}</p> : null}
      <h2>Waiting for a person ({waiting.length})</h2>
      {rows.length === 0 ? <p>No orders yet. Pay for a gift in the chat first.</p> : null}
      {rows.map((order) => (
        <article key={order.id} style={{ border: "1px solid #eee", borderRadius: 12, padding: 16, marginBottom: 12 }}>
          <strong>{order.publicNumber}</strong> · {order.status} · {order.sku} · ${(order.totalCents / 100).toFixed(2)}
          <div>{order.address ? `${order.address.name}, ${order.address.line1}, ${order.address.city} ${order.address.state}` : "No address"}</div>
          <div>Proof {order.proofApprovedAt ? "approved" : "missing"} · Paid {order.paidAt ? "yes" : "no"} · Human {order.humanApprovedAt ? order.humanApprovedBy : "no"}</div>
          <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
            {order.status === "awaiting_approval" ? <button onClick={() => act("approve", order.id)}>Approve</button> : null}
            {order.status === "approved" ? <button onClick={() => act("submit", order.id)}>Submit to supplier</button> : null}
            {order.status === "in_fulfillment" ? <button onClick={() => act("ship", order.id)}>Mark shipped</button> : null}
            {order.status === "in_fulfillment" || order.status === "shipped" ? <button onClick={() => act("delay", order.id)}>Simulate USPS delay</button> : null}
          </div>
          {order.previewPath ? <img alt="Proof" src={order.previewPath} style={{ width: 180, marginTop: 8 }} /> : null}
        </article>
      ))}
    </main>
  );
}
