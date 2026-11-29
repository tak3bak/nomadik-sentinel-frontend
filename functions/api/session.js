export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const sessionId = url.searchParams.get("session_id");

  if (!sessionId || !sessionId.startsWith("cs_")) {
    return new Response(JSON.stringify({ error: "Invalid session_id" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!env.STRIPE_SECRET_KEY) {
    return new Response(JSON.stringify({ error: "Missing STRIPE_SECRET_KEY" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  const stripeRes = await fetch(
    `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
    {
      headers: {
        Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      },
    }
  );

  if (!stripeRes.ok) {
    return new Response(JSON.stringify({ error: "Session lookup failed" }), {
      status: stripeRes.status,
      headers: { "Content-Type": "application/json" },
    });
  }

  const session = await stripeRes.json();
  const payload = {
    order_id: session.payment_intent || session.id,
    email: session.customer_details?.email || session.customer_email || null,
    country: session.customer_details?.address?.country || "US",
  };

  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}
