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

  let domain = (session.client_reference_id || "").trim();
  if (!domain && Array.isArray(session.custom_fields)) {
    for (const field of session.custom_fields) {
      const key = (field?.key || "").toLowerCase();
      const label = (field?.label?.custom || "").toLowerCase();
      if (key.includes("domain") || label.includes("domain") || label.includes("website")) {
        const val = (field?.text?.value || "").trim();
        if (val) {
          domain = val;
          break;
        }
      }
    }
  }

  const payload = {
    order_id: session.payment_intent || session.id,
    email: session.customer_details?.email || session.customer_email || null,
    country: session.customer_details?.address?.country || "US",
    domain: domain || null,
    amount_total: typeof session.amount_total === "number" ? session.amount_total : null,
    mode: session.mode || null,
  };

  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}
