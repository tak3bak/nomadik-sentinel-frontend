export interface MerchItem {
  id: string;
  sku: string;
  title: string;
  subtitle: string;
  priceUsd: number;
  variantId: string;
  image: string;
  specs: string[];
}

export const SHOPIFY_STORE_DOMAIN = "shop.nomadik.site";

export const NOMADIK_MERCH_CATALOG: MerchItem[] = [
  {
    id: "tactical-wordmark-hoodie",
    sku: "NMDK-HD-001",
    title: "Tactical Wordmark Heavyweight Hoodie",
    subtitle: "Matte Obsidian 440gsm Fleece • Sovereign Passage Lockup",
    priceUsd: 78,
    variantId: "REPLACE_WITH_VARIANT_ID_1",
    image: "/merch/01_tactical_wordmark_4500x5400.png",
    specs: ["100% Heavyweight Cotton", "Brushed Bronze-Gold & Warm Cream Print", "All Sales Final"],
  },
  {
    id: "runes-only-operator-tee",
    sku: "NMDK-TS-002",
    title: "Algiz-Raido Runes Operator Tee",
    subtitle: "Obsidian Boxy Fit • High-Contrast White Bindrune",
    priceUsd: 38,
    variantId: "REPLACE_WITH_VARIANT_ID_2",
    image: "/merch/02_runes_only_emblem_4500x5400.png",
    specs: ["240gsm Combed Cotton", "Oversized Center Stave Print", "All Sales Final"],
  },
  {
    id: "gold-shield-crest-hoodie",
    sku: "NMDK-HD-003",
    title: "Gold Shield Crest Pullover",
    subtitle: "Obsidian / Basalt • Circuit-Bordered N Crest",
    priceUsd: 82,
    variantId: "REPLACE_WITH_VARIANT_ID_3",
    image: "/merch/03_gold_shield_crest_4500x5400.png",
    specs: ["Double-Lined Hood", "300 DPI Archival DTG Print", "All Sales Final"],
  },
  {
    id: "industrial-cyber-crest-tee",
    sku: "NMDK-TS-004",
    title: "Industrial Cyber Crest Heavy Tee",
    subtitle: "Matte Obsidian • Aegis Perimeter Defense Insignia",
    priceUsd: 40,
    variantId: "REPLACE_WITH_VARIANT_ID_4",
    image: "/merch/04_industrial_cyber_crest_4500x5400.png",
    specs: ["240gsm Combed Cotton", "Calibration Reticle Detailing", "All Sales Final"],
  },
  {
    id: "active-defense-banner-crewneck",
    sku: "NMDK-CR-005",
    title: "Sentinel Active Defense Crewneck",
    subtitle: "Obsidian Heavyweight • Denver 39.7392° N Coordinates",
    priceUsd: 68,
    variantId: "REPLACE_WITH_VARIANT_ID_5",
    image: "/merch/05_active_defense_banner_4500x5400.png",
    specs: ["400gsm Ring-Spun Fleece", "Full-Back Statement Banner", "All Sales Final"],
  },
];

export function getShopifyCheckoutUrl(variantId: string, qty = 1): string {
  if (!variantId || variantId.startsWith("REPLACE_")) {
    return `https://${SHOPIFY_STORE_DOMAIN}`;
  }
  return `https://${SHOPIFY_STORE_DOMAIN}/cart/${variantId}:${qty}`;
}
