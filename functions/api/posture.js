export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const raw = (url.searchParams.get("domain") || "").trim().toLowerCase();
  const domainRegex = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
  if (!raw || !domainRegex.test(raw) || raw.endsWith(".local") || raw.endsWith(".internal") || raw === "localhost") {
    return new Response(JSON.stringify({ error: "Invalid or non-public domain" }), { status: 400, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  }
  const findings = [], remediations = [];
  let platform = "Custom / Web App", secScore = 100, uxScore = 100;
  const start = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const resp = await fetch(`https://${raw}`, { method: "GET", redirect: "follow", signal: controller.signal, headers: { "User-Agent": "NomadikEdgeAuditor/1.0 (+https://nomadik.site/storefront-audit)" } });
    clearTimeout(timer);
    const latency = Number(((Date.now() - start) / 1000).toFixed(2));
    const html = (await resp.text()).slice(0, 250000).toLowerCase();
    if (html.includes("myshopify.com") || html.includes("shopify")) platform = "Shopify";
    else if (html.includes("woocommerce") || html.includes("wp-content")) platform = "WordPress / WooCommerce";
    else if (html.includes("squarespace")) platform = "Squarespace";
    const checks = [
      ["strict-transport-security", 20, "Missing HSTS header", "Enable Strict-Transport-Security (max-age=31536000; includeSubDomains) at the edge."],
      ["content-security-policy", 25, "Missing Content-Security-Policy (CSP)", "Deploy a Content-Security-Policy to block unauthorized script injection and checkout skimming."],
      ["x-frame-options", 15, "Missing X-Frame-Options header", "Set X-Frame-Options: DENY or frame-ancestors in CSP to prevent clickjacking."],
      ["x-content-type-options", 10, "Missing X-Content-Type-Options header", "Add X-Content-Type-Options: nosniff to prevent MIME-sniffing attacks."]
    ];
    for (const [hdr, penalty, label, fix] of checks) {
      if (!resp.headers.get(hdr)) { secScore -= penalty; findings.push(label); remediations.push(fix); }
    }
    if (latency > 2.5) { uxScore -= 20; findings.push(`Slow initial load (${latency}s)`); remediations.push(`Reduce initial server response latency (${latency}s) via edge caching.`); }
    if (!html.includes('name="viewport"') && !html.includes("name='viewport'")) { uxScore -= 25; findings.push("Missing mobile viewport meta tag"); remediations.push("Add responsive <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">."); }
    if (!html.includes("<title>") || html.includes("<title></title>")) { uxScore -= 15; findings.push("Empty or missing <title> tag"); remediations.push("Add descriptive <title> metadata for search indexing."); }
    if (!html.includes('name="description"') && !html.includes("name='description'")) { uxScore -= 15; findings.push("Missing SEO meta description"); remediations.push("Populate <meta name=\"description\"> for organic snippet conversion."); }
    return new Response(JSON.stringify({ domain: raw, reachable: true, status_code: resp.status, latency_sec: latency, platform, security_score: Math.max(secScore, 0), ux_score: Math.max(uxScore, 0), findings, remediations, audited_at: new Date().toISOString() }), { status: 200, headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=120" } });
  } catch (err) {
    return new Response(JSON.stringify({ domain: raw, reachable: false, security_score: 0, ux_score: 0, platform: "Unreachable", findings: ["Connection or TLS handshake failed"], remediations: ["Verify DNS resolution and valid TLS certificate chain."], audited_at: new Date().toISOString() }), { status: 200, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  }
}
