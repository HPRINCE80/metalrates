"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const POLL_MS = 30_000;
// Illustrative per-city premium over the base rate. Replace with real city data if you have it.
const CITIES = { Bareilly: 0, Delhi: 0.002, Mumbai: 0.004, Jaipur: -0.002, Chennai: 0.006, Kolkata: 0.001 };
const METALS = ["gold", "silver", "platinum"];

const inr = (n) => "₹" + Math.round(n || 0).toLocaleString("en-IN");
const inr2 = (n) => "₹" + (n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export default function Home() {
  const [rates, setRates] = useState(null);
  const [status, setStatus] = useState({ state: "loading", at: null });
  const [metal, setMetal] = useState("silver");
  const [city, setCity] = useState("Bareilly");
  const [weight, setWeight] = useState("10");
  const [making, setMaking] = useState("12");
  const [gst, setGst] = useState("3");
  const [amount, setAmount] = useState("10000");
  const [flash, setFlash] = useState("");
  const prev = useRef(null);
  const today = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/rates", { cache: "no-store" });
      if (!res.ok) throw new Error(res.status);
      const j = await res.json();
      setRates((old) => {
        prev.current = old;
        return { gold: j.gold, silver: j.silver, platinum: j.platinum };
      });
      setStatus({ state: j.demo ? "demo" : j.stale ? "stale" : "live", at: new Date() });
    } catch {
      setStatus((s) => ({ state: "offline", at: s.at }));
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, POLL_MS);
    const onVis = () => !document.hidden && load();
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", onVis); };
  }, [load]);

  // flash the rate when it moves
  useEffect(() => {
    if (!rates || !prev.current) return;
    const d = rates[metal] - prev.current[metal];
    if (d) { setFlash(d > 0 ? "up" : "down"); const t = setTimeout(() => setFlash(""), 1200); return () => clearTimeout(t); }
  }, [rates, metal]);

  const perGram = rates ? rates[metal] * (1 + CITIES[city]) : 0;
  const w = parseFloat(weight) || 0;
  const mk = parseFloat(making) || 0;
  const g = parseFloat(gst) || 0;
  const base = w * perGram;
  const makingCharge = (base * mk) / 100;
  const gstValue = ((base + makingCharge) * g) / 100;
  const total = base + makingCharge + gstValue;
  const amt = parseFloat(amount) || 0;

  const statusText = {
    loading: "Connecting…",
    live: "Live",
    demo: "Demo data (add METAL_API_KEY for real rates)",
    stale: "Showing last known rates (API issue)",
    offline: "Offline, retrying…",
  }[status.state];

  return (
    <main className="wrap">
      <div className="row between">
        <div className="row">
          <div className="pill">{today}</div>
          <div className="tabs" role="group" aria-label="Metal">
            {METALS.map((m) => (
              <button key={m} aria-pressed={metal === m} onClick={() => setMetal(m)}>{cap(m)}</button>
            ))}
          </div>
        </div>
        <select value={city} onChange={(e) => setCity(e.target.value)} aria-label="City" className="auto">
          {Object.keys(CITIES).map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>

      <div className="rates">
        <div className="rate">
          <small>{cap(metal)} /g</small>
          <b className={flash ? `flash-${flash}` : ""}>{rates ? inr2(perGram) : "–"}</b>
        </div>
        <div className="rate">
          <small>{cap(metal)} /kg</small>
          <b className={flash ? `flash-${flash}` : ""}>{rates ? inr(perGram * 1000) : "–"}</b>
        </div>
      </div>

      <div className="status">
        <span className={`dot ${status.state}`} />
        <span>{statusText}{status.at && ` · updated ${status.at.toLocaleTimeString("en-IN")}`}</span>
      </div>

      <h2>Calculator</h2>
      <div className="grid3">
        <div><label htmlFor="w">Weight (gm)</label>
          <input id="w" type="number" min="0" value={weight} onChange={(e) => setWeight(e.target.value)} /></div>
        <div><label htmlFor="mk">Making (%)</label>
          <input id="mk" type="number" min="0" value={making} onChange={(e) => setMaking(e.target.value)} /></div>
        <div><label htmlFor="gst">GST</label>
          <select id="gst" value={gst} onChange={(e) => setGst(e.target.value)}>
            <option value="3">Incl. 3%</option>
            <option value="0">No GST</option>
          </select></div>
      </div>

      <div className="result">
        <div className="lines">
          <div><span>Base value</span><span>{inr(base)}</span></div>
          <div><span>Making charges</span><span>{inr(makingCharge)}</span></div>
          <div><span>GST ({g}%)</span><span>{inr(gstValue)}</span></div>
        </div>
        <div className="total"><span>Total amount</span><b>{inr(total)}</b><small>Incl. all charges</small></div>
      </div>

      <div className="worth">
        <b>Know your money&rsquo;s worth</b>
        <p>Enter an amount to see how much {metal} you can buy.</p>
        <div className="row nowrap">
          <input type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount in rupees" />
        </div>
        <p className="out">{inr(amt)} buys about {perGram ? (amt / perGram).toFixed(2) : "–"} g of {metal}.</p>
      </div>
    </main>
  );
}
