import React from "react";
import { NOMADIK_MERCH_CATALOG, getShopifyCheckoutUrl } from "../merchConfig";

export default function Merch() {
  return (
    <div className="min-h-screen bg-[#121417] text-[#F5F0E6] px-6 py-16 font-sans">
      <div className="max-w-6xl mx-auto">
        <div className="border-b border-[#C8A96E]/30 pb-8 mb-12 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs tracking-[0.25em] text-[#C8A96E] uppercase mb-2">
              NOMADIK // FIELD ISSUE APPAREL &amp; GEAR
            </p>
            <h1 className="text-3xl md:text-5xl font-bold tracking-tight">
              Tactical Defense Merch
            </h1>
          </div>
          <a
            href="/"
            className="font-mono text-xs text-[#C8A96E] hover:underline uppercase tracking-widest"
          >
            &larr; Return to Sentinel Platform
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {NOMADIK_MERCH_CATALOG.map((item) => (
            <div
              key={item.id}
              className="relative bg-[#1B1F26] border border-[#C8A96E]/25 p-6 flex flex-col justify-between"
            >
              <span className="absolute top-2 left-2 font-mono text-[10px] text-[#C8A96E]/60">+</span>
              <span className="absolute top-2 right-2 font-mono text-[10px] text-[#C8A96E]/60">+</span>
              <span className="absolute bottom-2 left-2 font-mono text-[10px] text-[#C8A96E]/60">+</span>
              <span className="absolute bottom-2 right-2 font-mono text-[10px] text-[#C8A96E]/60">+</span>

              <div>
                <div className="flex items-center justify-between font-mono text-xs text-[#C8A96E] mb-4">
                  <span>{item.sku}</span>
                  <span>${item.priceUsd}.00 USD</span>
                </div>
                <div className="bg-[#121417] border border-[#C8A96E]/15 aspect-square flex items-center justify-center p-4 mb-6">
                  <img
                    src={item.image}
                    alt={item.title}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <h2 className="text-xl font-semibold mb-2">{item.title}</h2>
                <p className="text-sm text-[#F5F0E6]/75 mb-4">{item.subtitle}</p>
                <ul className="font-mono text-xs text-[#F5F0E6]/60 space-y-1 mb-6">
                  {item.specs.map((spec) => (
                    <li key={spec}>// {spec}</li>
                  ))}
                </ul>
              </div>

              <a
                href={getShopifyCheckoutUrl(item.variantId, 1)}
                target="_blank"
                rel="noopener noreferrer"
                className="block w-full text-center font-mono text-xs font-bold uppercase tracking-widest py-3 bg-[#C8A96E] text-[#121417] hover:bg-[#F5F0E6] transition-colors"
              >
                Acquire via Shopify &rarr;
              </a>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
