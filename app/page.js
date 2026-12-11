"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const POLL_MS = 30_000;
const STORAGE_KEY = "metal-rates-preferences";
// Illustrative per-city premium over the base rate. Replace with real city data if you have it.
const CITIES = {
  Bareilly: 0,
  Delhi: 0.002,
  Mumbai: 0.004,
  Jaipur: -0.002,
  Chennai: 0.006,
  Kolkata: 0.001,
};
const METALS = ["gold", "silver", "platinum"];
const WEIGHT_PRESETS = [
  { label: "1 g", value: "1" },
  { label: "5 g", value: "5" },
  { label: "10 g", value: "10" },
  { label: "1 tola", value: "11.664" },
  { label: "20 g", value: "20" },
];
const AMOUNT_PRESETS = ["5000", "10000", "25000"];

const inr = (n) => "₹" + Math.round(n || 0).toLocaleString("en-IN");
const inr2 = (n) =>
  "₹" +
  (n || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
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
  const [today, setToday] = useState("");
  const [preferencesReady, setPreferencesReady] = useState(false);
  const [preferencesSaved, setPreferencesSaved] = useState(false);
  const [shareMessage, setShareMessage] = useState("");
  const prev = useRef(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/rates", { cache: "no-store" });
      if (!res.ok) throw new Error(res.status);
      const data = await res.json();
      setRates((old) => {
        prev.current = old;
        return {
          gold: data.gold,
          silver: data.silver,
          platinum: data.platinum,
        };
      });
      const updatedAt = new Date(data.updatedAt || Date.now());
      setStatus({
        state: data.demo ? "demo" : data.stale ? "stale" : "live",
        at: Number.isNaN(updatedAt.getTime()) ? new Date() : updatedAt,
      });
    } catch {
      setStatus((current) => ({ state: "offline", at: current.at }));
    }
  }, []);

  useEffect(() => {
    setToday(
      new Date().toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    );

    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (saved && typeof saved === "object") {
        if (METALS.includes(saved.metal)) setMetal(saved.metal);
        if (Object.prototype.hasOwnProperty.call(CITIES, saved.city)) {
          setCity(saved.city);
        }
        if (typeof saved.weight === "string") setWeight(saved.weight);
        if (typeof saved.making === "string") setMaking(saved.making);
        if (saved.gst === "0" || saved.gst === "3") setGst(saved.gst);
        if (typeof saved.amount === "string") setAmount(saved.amount);
      }
    } catch {
      // Preferences are optional; continue with the defaults if storage is unavailable.
    }
    setPreferencesReady(true);
  }, []);

  useEffect(() => {
    if (!preferencesReady) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ metal, city, weight, making, gst, amount }),
      );
      setPreferencesSaved(true);
    } catch {
      setPreferencesSaved(false);
    }
  }, [preferencesReady, metal, city, weight, making, gst, amount]);

  useEffect(() => {
    load();
    const id = setInterval(load, POLL_MS);
    const onVisibilityChange = () => !document.hidden && load();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [load]);

  useEffect(() => {
    if (!rates || !prev.current) return;
    const difference = rates[metal] - prev.current[metal];
    if (!difference) return;
    setFlash(difference > 0 ? "up" : "down");
    const timeout = setTimeout(() => setFlash(""), 1200);
    return () => clearTimeout(timeout);
  }, [rates, metal]);

  const perGram = rates ? rates[metal] * (1 + CITIES[city]) : 0;
  const grams = Number.parseFloat(weight) || 0;
  const makingPercent = Number.parseFloat(making) || 0;
  const gstPercent = Number.parseFloat(gst) || 0;
  const base = grams * perGram;
  const makingCharge = (base * makingPercent) / 100;
  const gstValue = ((base + makingCharge) * gstPercent) / 100;
  const total = base + makingCharge + gstValue;
  const budget = Number.parseFloat(amount) || 0;

  const statusText = {
    loading: "Connecting",
    live: "Live rates",
    demo: "Sample rates",
    stale: "Last available rates",
    offline: "Connection issue",
  }[status.state];

  const statusDescription = {
    loading: "Getting the latest prices…",
    live: "Prices refresh automatically every 30 seconds.",
    demo: "Sample prices only — live rates are not connected.",
    stale: "Showing the last available prices while we retry.",
    offline: "We couldn't reach the rate service. Try refreshing.",
  }[status.state];

  function refreshRates() {
    setStatus((current) => ({ ...current, state: "loading" }));
    load();
  }

  async function shareEstimate() {
    const estimate = `${grams || 0} g of ${cap(metal)} in ${city} is approximately ${inr(total)}, including ${makingPercent}% making charges and ${gstPercent}% GST. Indicative rate: ${inr2(perGram)} per gram.`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: "My metal price estimate",
          text: estimate,
          url: window.location.href,
        });
        return;
      }
      await navigator.clipboard.writeText(`${estimate} ${window.location.href}`);
      setShareMessage("Estimate copied — share it with someone.");
    } catch (error) {
      if (error.name !== "AbortError") {
        setShareMessage("Sharing isn't available right now. Please try again.");
      }
    }
  }

  return (
    <main className="wrap home-wrap">
      <header className="home-header">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">M</div>
          <div>
            <span className="brand-name">METAL RATES</span>
            <span className="brand-tagline">Make every gram count.</span>
          </div>
        </div>
        <div className="header-actions">
          <div className="market-status" aria-live="polite">
            <div className={`status-label ${status.state}`}>
              <span className={`dot ${status.state}`} />
              <strong>{statusText}</strong>
            </div>
            <span className="status-description">
              {status.at &&
                `Updated ${status.at.toLocaleTimeString("en-IN", {
                  hour: "numeric",
                  minute: "2-digit",
                })} · `}
              {statusDescription}
            </span>
          </div>
          <a className="customer-entry" href="/admin">
            Customer area <span aria-hidden="true">→</span>
          </a>
        </div>
      </header>

      <section className="home-intro">
        <p className="eyebrow">INDIAN METAL PRICES · {today || "TODAY"}</p>
        <h1>Know the rate.<br />Plan your purchase.</h1>
        <p>
          Check today&apos;s gold, silver and platinum prices, then estimate
          your total with making charges and GST.
        </p>
      </section>

      <section className="market-section" aria-labelledby="market-heading">
        <div className="section-heading">
          <div>
            <h2 id="market-heading">Today&apos;s indicative rates</h2>
            <p>Choose a metal to update your calculator.</p>
          </div>
          <label className="city-control" htmlFor="city">
            <span>Your city</span>
            <select
              id="city"
              value={city}
              onChange={(event) => setCity(event.target.value)}
            >
              {Object.keys(CITIES).map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="metal-cards" role="group" aria-label="Select a metal">
          {METALS.map((name) => {
            const rate = rates ? rates[name] * (1 + CITIES[city]) : null;
            return (
              <button
                className={`metal-card ${metal === name ? "selected" : ""}`}
                type="button"
                key={name}
                aria-pressed={metal === name}
                onClick={() => setMetal(name)}
              >
                <span className="metal-card-top">
                  <span>{cap(name)}</span>
                  {metal === name && <span className="selected-label">Selected</span>}
                </span>
                <strong className={metal === name && flash ? `flash-${flash}` : ""}>
                  {rate === null ? "—" : inr2(rate)}
                </strong>
                <span className="metal-card-units">per gram <i>·</i> {rate === null ? "—" : inr(rate * 1000)} / kg</span>
              </button>
            );
          })}
        </div>
        <p className="rate-disclaimer">
          City adjustments are estimates. Final shop rates and charges may differ.
        </p>
      </section>

      <section className="calculator-section" aria-labelledby="calculator-heading">
        <div className="section-heading calculator-heading">
          <div>
            <p className="eyebrow">YOUR QUICK ESTIMATE</p>
            <h2 id="calculator-heading">Plan your purchase</h2>
            <p>Adjust the details to see your estimated total instantly.</p>
          </div>
          <button
            className="refresh-button"
            type="button"
            onClick={refreshRates}
            disabled={status.state === "loading"}
          >
            Refresh rates
          </button>
        </div>

        <div className="calculator-card">
          <div className="calculator-fields">
            <div className="field-group">
              <label htmlFor="weight">Weight <span>(grams)</span></label>
              <input
                id="weight"
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={weight}
                onChange={(event) => setWeight(event.target.value)}
              />
              <div className="preset-list" role="group" aria-label="Common weights">
                {WEIGHT_PRESETS.map((preset) => (
                  <button
                    className={weight === preset.value ? "preset active" : "preset"}
                    key={preset.label}
                    type="button"
                    aria-pressed={weight === preset.value}
                    onClick={() => setWeight(preset.value)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="field-group">
              <label htmlFor="making">Making charges <span>(%)</span></label>
              <input
                id="making"
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={making}
                onChange={(event) => setMaking(event.target.value)}
              />
              <small>Enter the making charge from your jeweller.</small>
            </div>
            <div className="field-group">
              <label htmlFor="gst">GST</label>
              <select
                id="gst"
                value={gst}
                onChange={(event) => setGst(event.target.value)}
              >
                <option value="3">Include 3%</option>
                <option value="0">No GST</option>
              </select>
              <small>Change this to match your estimate.</small>
            </div>
          </div>

          <div className="estimate-card" aria-live="polite">
            <div className="estimate-lines">
              <div><span>Metal value</span><span>{rates ? inr(base) : "—"}</span></div>
              <div><span>Making charges</span><span>{rates ? inr(makingCharge) : "—"}</span></div>
              <div><span>GST ({gstPercent}%)</span><span>{rates ? inr(gstValue) : "—"}</span></div>
            </div>
            <div className="estimate-total">
              <span>Estimated total</span>
              <strong>{rates ? inr(total) : "—"}</strong>
              <small>
                {grams > 0 ? `${grams} g of ${cap(metal)} · ${city}` : "Enter a weight to calculate"}
              </small>
            </div>
          </div>

          <div className="estimate-actions">
            <span>Estimate only — confirm the final price with your jeweller.</span>
            <button className="share-button" type="button" onClick={shareEstimate} disabled={!rates || grams <= 0}>
              Share estimate
            </button>
          </div>
          {shareMessage && <p className="share-message" role="status">{shareMessage}</p>}
        </div>
      </section>

      <section className="budget-section" aria-labelledby="budget-heading">
        <div>
          <p className="eyebrow">WORK BACKWARDS FROM YOUR BUDGET</p>
          <h2 id="budget-heading">What can your money buy?</h2>
          <p>Get a quick idea of how much {metal} fits your budget at today&apos;s rate.</p>
        </div>
        <div className="budget-tool">
          <label htmlFor="budget">Your budget</label>
          <div className="budget-input">
            <span aria-hidden="true">₹</span>
            <input
              id="budget"
              type="number"
              min="0"
              inputMode="numeric"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </div>
          <div className="preset-list budget-presets" role="group" aria-label="Common budgets">
            {AMOUNT_PRESETS.map((preset) => (
              <button
                className={amount === preset ? "preset active" : "preset"}
                key={preset}
                type="button"
                aria-pressed={amount === preset}
                onClick={() => setAmount(preset)}
              >
                {inr(Number(preset))}
              </button>
            ))}
          </div>
          <p className="budget-answer">
            {rates
              ? `${inr(budget)} buys about ${(budget / perGram).toFixed(2)} g of ${metal}.`
              : "Rates will appear here when connected."}
          </p>
        </div>
      </section>

      <footer className="home-footer">
        <span>
          {preferencesSaved
            ? "Your calculator settings are saved on this device for next time."
            : "Your rates are indicative and may change throughout the day."}
        </span>
        <span>Rates refresh every 30 seconds.</span>
      </footer>
    </main>
  );
}
