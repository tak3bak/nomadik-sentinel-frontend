const TOLERANCE_SEC = 300;

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function timingSafeEqualHex(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function verifyStripeSignature(rawBody, sigHeader, secret) {
  if (!sigHeader || !secret) return false;

  let timestamp = null;
  const signatures = [];
  for (const part of sigHeader.split(",")) {
    const [k, v] = part.trim().split("=");
    if (k === "t") timestamp = Number(v);
    if (k === "v1" && v) signatures.push(v);
  }

  if (!timestamp || !Number.isFinite(timestamp) || signatures.length === 0) {
    return false;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - timestamp) > TOLERANCE_SEC) {
    return false;
  }

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signedPayload = `${timestamp}.${rawBody}`;
  const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(signedPayload));
  const expectedHex = Array.from(new Uint8Array(mac))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return signatures.some((sig) => timingSafeEqualHex(sig, expectedHex));
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function sendBrevoEmail(env, { to, subject, htmlContent, textContent }) {
  const apiKey = (env.BREVO_API_KEY || "").trim();
  if (!apiKey || !to || to.length === 0) {
    return { skipped: true, reason: "Missing BREVO_API_KEY or recipient" };
  }

  const senderEmail = (env.BREVO_SENDER_EMAIL || "ops@outbound.nomadik.site").trim();
  const senderName = (env.BREVO_SENDER_NAME || "Nomadik Security Operations").trim();

  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      sender: { name: senderName, email: senderEmail },
      to,
      subject,
      htmlContent,
      textContent,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Brevo API ${res.status}: ${errText}`);
  }
  return await res.json();
}

async function forwardToBackend(env, rawBody, sigHeader) {
  const backendUrl = (env.BACKEND_WEBHOOK_URL || "https://api.nomadik.site/webhook").trim();
  if (!backendUrl) return { skipped: true };

  try {
    const res = await fetch(backendUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Stripe-Signature": sigHeader,
      },
      body: rawBody,
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, body: text.slice(0, 300) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const webhookSecret = (env.STRIPE_WEBHOOK_SECRET || "").trim();
  if (!webhookSecret) {
    return jsonResponse({ detail: "Missing STRIPE_WEBHOOK_SECRET configuration." }, 500);
  }

  const rawBody = await request.text();
  const sigHeader = request.headers.get("Stripe-Signature") || "";
  const valid = await verifyStripeSignature(rawBody, sigHeader, webhookSecret);
  if (!valid) {
    return jsonResponse({ detail: "Invalid Stripe-Signature header." }, 401);
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ detail: "Malformed JSON payload." }, 400);
  }

  const backendResult = await forwardToBackend(env, rawBody, sigHeader);

  if (event.type !== "checkout.session.completed") {
    return jsonResponse({ received: true, ignored: event.type, backend: backendResult });
  }

  const session = event.data?.object || {};
  const meta = session.metadata || {};
  const tier = meta.tier || "sentinel_core";
  const targetDomain = session.client_reference_id || meta.target_domain || "unassigned";
  const customerEmail = (
    session.customer_details?.email ||
    session.customer_email ||
    ""
  ).trim();
  const amountUsd =
    typeof session.amount_total === "number"
      ? `$${(session.amount_total / 100).toFixed(2)} ${(session.currency || "usd").toUpperCase()}`
      : "N/A";
  const opsEmail = (env.OPS_ALERT_EMAIL || "kalen@nomadik.site").trim();

  const dispatchTasks = [];

  dispatchTasks.push(
    sendBrevoEmail(env, {
      to: [{ email: opsEmail, name: "Nomadik Ops" }],
      subject: `[SENTINEL SALE] ${tier} | ${targetDomain} (${amountUsd})`,
      textContent: `Checkout Session Completed\nSession: ${session.id}\nTier: ${tier}\nDomain: ${targetDomain}\nCustomer: ${customerEmail || "N/A"}\nAmount: ${amountUsd}\nPayment Status: ${session.payment_status}\nBackend Provisioning: ${JSON.stringify(backendResult)}`,
      htmlContent: `<div style="font-family:monospace;background:#05070B;color:#E2E8F0;padding:24px;border:1px solid #D4AF37;">
        <h2 style="color:#F3C64F;margin-top:0;">// NEW SENTINEL PROVISIONING ORDER</h2>
        <p><strong>Tier:</strong> ${escapeHtml(tier)}</p>
        <p><strong>Target Domain:</strong> ${escapeHtml(targetDomain)}</p>
        <p><strong>Customer Email:</strong> ${escapeHtml(customerEmail || "N/A")}</p>
        <p><strong>Amount:</strong> ${escapeHtml(amountUsd)}</p>
        <p><strong>Session ID:</strong> ${escapeHtml(session.id)}</p>
        <p><strong>Backend Provisioning:</strong> ${escapeHtml(JSON.stringify(backendResult))}</p>
      </div>`,
    })
  );

  if (customerEmail) {
    dispatchTasks.push(
      sendBrevoEmail(env, {
        to: [{ email: customerEmail }],
        subject: `Nomadik Security Sentinel — Deployment Confirmed (${targetDomain})`,
        textContent: `Thank you for deploying Nomadik Security Sentinel (${tier}) for ${targetDomain}. Reference ID: ${session.id}. Your baseline perimeter scan is now queued.`,
        htmlContent: `<div style="font-family:sans-serif;background:#05070B;color:#E2E8F0;padding:28px;border:1px solid #D4AF37;border-radius:8px;max-width:560px;">
          <div style="font-family:monospace;color:#F3C64F;font-size:12px;">NOMADIK SECURITY OPERATIONS</div>
          <h1 style="color:#FFFFFF;font-size:20px;margin:8px 0 16px;">Sentinel Deployment Confirmed</h1>
          <p style="color:#CBD5E1;line-height:1.6;">Your subscription/engagement (<strong>${escapeHtml(tier)}</strong>) for perimeter target <strong>${escapeHtml(targetDomain)}</strong> is active.</p>
          <p style="font-family:monospace;font-size:12px;color:#94A3B8;">Order Reference: ${escapeHtml(session.id)}</p>
          <p style="color:#CBD5E1;line-height:1.6;margin-top:16px;">Baseline DNS, TLS, and edge exposure telemetry has been initiated. Reply directly to this email if you need to add secondary domains or webhook endpoints.</p>
        </div>`,
      })
    );
  }

  try {
    const results = await Promise.all(dispatchTasks);
    return jsonResponse({
      received: true,
      session_id: session.id,
      tier,
      target_domain: targetDomain,
      backend: backendResult,
      brevo: results,
    });
  } catch (err) {
    return jsonResponse({ detail: `Webhook email dispatch error: ${err.message}`, backend: backendResult }, 502);
  }
}
