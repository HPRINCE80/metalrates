import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const OZ = 31.1035; // grams per troy ounce
const CACHE_MS = 60_000;
const FALLBACK = { gold: 11660, silver: 175, platinum: 3150 };

let cache = { at: 0, data: null };

async function fromApi() {
  const key = process.env.METAL_API_KEY;
  const duty = parseFloat(process.env.IMPORT_DUTY || "1.06");
  const url = `https://api.metalpriceapi.com/v1/latest?api_key=${key}&base=USD&currencies=XAU,XAG,XPT,INR`;
  const res = await fetch(url, { cache: "no-store" });
  const j = await res.json();
  if (!j.success) throw new Error(JSON.stringify(j.error || j));
  // API returns ounces per 1 USD, so USD per ounce = 1 / rate
  const perGram = (c) => ((1 / j.rates[c]) * j.rates.INR / OZ) * duty;
  return {
    gold: perGram("XAU"),
    silver: perGram("XAG"),
    platinum: perGram("XPT"),
    demo: false,
  };
}

// No API key? Return slowly drifting demo values so the UI still works.
function demo() {
  const t = Date.now() / 60000;
  const wobble = (seed) => 1 + Math.sin(t / 3 + seed) * 0.004 + Math.sin(t * 1.7 + seed) * 0.0015;
  return {
    gold: FALLBACK.gold * wobble(1),
    silver: FALLBACK.silver * wobble(2),
    platinum: FALLBACK.platinum * wobble(3),
    demo: true,
  };
}

export async function GET() {
  try {
    if (!process.env.METAL_API_KEY) {
      return NextResponse.json({ ...demo(), updatedAt: new Date().toISOString() });
    }
    if (!cache.data || Date.now() - cache.at > CACHE_MS) {
      cache = { at: Date.now(), data: await fromApi() };
    }
    return NextResponse.json({ ...cache.data, updatedAt: new Date(cache.at).toISOString() });
  } catch (e) {
    // Serve stale data if we have it, otherwise demo values
    const body = cache.data ? { ...cache.data, stale: true } : demo();
    return NextResponse.json({ ...body, updatedAt: new Date().toISOString(), error: String(e.message || e) });
  }
}
