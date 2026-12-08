const DOMAIN_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

const TIER_CONFIG = {
  sentinel_core: {
    name: "Nomadik Sentinel Core",
    description: "24/7 external attack-surface monitoring, DNS/TLS drift alerts, and spoof protection.",
    amount_cents: 9900,
    mode: "subscription",
    interval: "month",
    price_env: "STRIPE_PRICE_SENTINEL_CORE",
    fallback_link: "https://buy.stripe.com/9B6fZg5jM84j44seDdd7q0b",
  },
  sentinel_compliance: {
    name: "Nomadik Sentinel Compliance",
    description: "Multi-domain posture auditing (up to 5 domains), GPG-signed evidence vaults, and insurer reports.",
    amount_cents: 29900,
    mode: "subscription",
    interval: "month",
    price_env: "STRIPE_PRICE_SENTINEL_COMPLIANCE",
    fallback_link: "https://buy.stripe.com/00wcN4fYq2JZfNacv5d7q0c",
  },
  sentinel_active: {
    name: "Nomadik Sentinel Active Defense",
    description: "Full SIEM telemetry, automated firewall containment, and AI-triaged incident response.",
    amount_cents: 49900,
    mode: "subscription",
    interval: "month",
    price_env: "STRIPE_PRICE_SENTINEL_ACTIVE",
    fallback_link: "https://buy.stripe.com/aFa00i7rU84jfNaamXd7q0d",
  },
  sentinel_enterprise: {
    name: "Nomadik Sentinel Enterprise",
    description: "Dedicated multi-site active defense, custom Wazuh/SIEM rulesets, and priority incident SLA.",
    amount_cents: 129900,
    mode: "subscription",
    interval: "month",
    price_env: "STRIPE_PRICE_SENTINEL_ENTERPRISE",
    fallback_link: "https://buy.stripe.com/14A4gy7rU3O3bwUbr1d7q0e",
  },
  emergency_1499: {
    name: "4-Hour Rapid Emergency Response & Containment",
    description: "Immediate perimeter isolation, credential/CORS closure within 4 hours, plus 30 days Active Defense.",
    amount_cents: 149900,
    mode: "payment",
    interval: null,
    price_env: "STRIPE_PRICE_EMERGENCY_1499",
    fallback_link: "https://buy.stripe.com/6oU00ibIa3O3bwUdz9d7q0f",
  },
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  let body = {};
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ detail: "Invalid JSON payload." }, 400);
  }

  const tier = String(body.tier || "sentinel_core").trim().toLowerCase();
  const spec = TIER_CONFIG[tier];
  if (!spec) {
    return jsonResponse({ detail: `Unsupported tier: ${tier}` }, 400);
  }

  let domain = null;
  if (body.domain) {
    const cleaned = String(body.domain)
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .split("/")[0];
    if (cleaned) {
      if (!DOMAIN_REGEX.test(cleaned)) {
        return jsonResponse({ detail: "Invalid target domain format." }, 400);
      }
      domain = cleaned;
    }
  }

  let fallbackUrl = spec.fallback_link;
  if (domain) {
    fallbackUrl += `${fallbackUrl.includes("?") ? "&" : "?"}client_reference_id=${encodeURIComponent(domain)}`;
  }

  const stripeKey = (env.STRIPE_SECRET_KEY || "").trim();
  if (!stripeKey) {
    return jsonResponse({
      checkout_url: fallbackUrl,
      tier,
      mode: spec.mode,
      domain,
      source: "payment_link_fallback",
    });
  }

  const origin = new URL(request.url).origin;
  const successUrl = `${origin}/thanks.html?session_id={CHECKOUT_SESSION_ID}`;
  const cancelUrl = `${origin}/#pricing`;

  const form = new URLSearchParams();
  form.set("mode", spec.mode);
  form.set("success_url", successUrl);
  form.set("cancel_url", cancelUrl);
  form.set("allow_promotion_codes", "true");
  form.set("automatic_tax[enabled]", "true");
  form.set("billing_address_collection", "auto");
  form.set("metadata[tier]", tier);
  form.set("metadata[target_domain]", domain || "unassigned");
  form.set("metadata[platform]", "nomadik-sentinel");

  if (domain) {
    form.set("client_reference_id", domain);
  }
  if (body.customer_email) {
    form.set("customer_email", String(body.customer_email).trim().toLowerCase());
  }

  const priceId = (env[spec.price_env] || "").trim();
  if (priceId) {
    form.set("line_items[0][price]", priceId);
    form.set("line_items[0][quantity]", "1");
  } else {
    form.set("line_items[0][price_data][currency]", "usd");
    form.set("line_items[0][price_data][unit_amount]", String(spec.amount_cents));
    form.set("line_items[0][price_data][tax_behavior]", "exclusive");
    form.set("line_items[0][price_data][product_data][name]", spec.name);
    form.set("line_items[0][price_data][product_data][description]", spec.description);
    form.set("line_items[0][price_data][product_data][tax_code]", "txcd_10000000");
    if (spec.mode === "subscription") {
      form.set("line_items[0][price_data][recurring][interval]", spec.interval);
    }
    form.set("line_items[0][quantity]", "1");
  }

  const metaScope = spec.mode === "subscription" ? "subscription_data" : "payment_intent_data";
  form.set(`${metaScope}[metadata][tier]`, tier);
  form.set(`${metaScope}[metadata][target_domain]`, domain || "unassigned");
  form.set(`${metaScope}[metadata][platform]`, "nomadik-sentinel");

  const stripeRes = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${stripeKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form.toString(),
  });

  const session = await stripeRes.json();
  if (!stripeRes.ok || !session.url) {
    return jsonResponse(
      { detail: session?.error?.message || "Failed to create Stripe Checkout session." },
      502
    );
  }

  return jsonResponse({
    checkout_url: session.url,
    session_id: session.id,
    tier,
    mode: spec.mode,
    domain,
    source: "stripe_session",
  });
}
