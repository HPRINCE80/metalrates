"use client";

import { useEffect, useState } from "react";
import { METALS, QUALITIES } from "@/lib/metals";

const emptyForm = {
  name: "",
  mobile: "",
  address: "",
  metal: METALS[0],
  quality: QUALITIES[METALS[0]][0],
  weight: "",
};

export default function AdminPage() {
  const [customers, setCustomers] = useState([]);
  const [unlocked, setUnlocked] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function lock() {
    setUnlocked(false);
    setCustomers([]);
    setPasscode("");
    setError("");
    setMessage("");
  }

  async function handleUnauthorized(response) {
    if (response.status !== 401) return false;
    lock();
    return true;
  }

  async function loadCustomers() {
    try {
      const response = await fetch("/api/customers", { cache: "no-store" });
      if (response.status === 401) {
        lock();
        return;
      }
      if (!response.ok) throw new Error("Unable to load customers.");
      const data = await response.json();
      setCustomers(data.customers);
      setUnlocked(true);
    } catch (err) {
      setError(err.message || "Unable to load customers.");
    }
  }

  useEffect(() => {
    loadCustomers();
  }, []);

  async function unlock(event) {
    event.preventDefault();
    setError("");
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to unlock.");

      const customersResponse = await fetch("/api/customers", {
        cache: "no-store",
      });
      if (await handleUnauthorized(customersResponse)) {
        setError("Session verification failed. Please try again.");
        return;
      }
      if (!customersResponse.ok) {
        const result = await customersResponse.json();
        throw new Error(result.error || "Unable to load customers.");
      }
      const result = await customersResponse.json();
      setCustomers(result.customers);
      setUnlocked(true);
      setPasscode("");
    } catch (err) {
      setError(err.message || "Unable to unlock.");
    }
  }

  async function logout() {
    try {
      const response = await fetch("/api/admin/login", { method: "DELETE" });
      if (!response.ok) throw new Error("Unable to lock the customer area.");
      lock();
    } catch (err) {
      setError(err.message || "Unable to lock the customer area.");
    }
  }

  async function addCustomer(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, weight: Number(form.weight) }),
      });
      if (await handleUnauthorized(response)) return;
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to add customer.");

      setCustomers((current) => [data.customer, ...current]);
      setForm(emptyForm);
      setMessage("Customer added.");
    } catch (err) {
      setError(err.message || "Unable to add customer.");
    }
  }

  async function removeCustomer(customer) {
    if (!window.confirm(`Delete ${customer.name}?`)) return;
    setError("");
    setMessage("");
    try {
      const response = await fetch(
        `/api/customers?id=${encodeURIComponent(customer.id)}`,
        { method: "DELETE" },
      );
      if (await handleUnauthorized(response)) return;
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to delete customer.");
      setCustomers((current) =>
        current.filter((saved) => saved.id !== customer.id),
      );
      setMessage("Customer deleted.");
    } catch (err) {
      setError(err.message || "Unable to delete customer.");
    }
  }

  if (!unlocked) {
    return (
      <main className="wrap admin-wrap">
        <form className="passcode-form" onSubmit={unlock}>
          <label htmlFor="admin-passcode">Passcode</label>
          <input
            id="admin-passcode"
            type="password"
            autoComplete="current-password"
            value={passcode}
            onChange={(event) => setPasscode(event.target.value)}
            required
          />
          <button className="btn" type="submit">Unlock</button>
          {error && <p className="err" role="alert">{error}</p>}
        </form>
      </main>
    );
  }

  return (
    <main className="wrap admin-wrap">
      <div className="admin-heading">
        <h1>Customers</h1>
        <button className="btn ghost" type="button" onClick={logout}>Lock</button>
      </div>

      <form className="cform" onSubmit={addCustomer}>
        <div>
          <label htmlFor="customer-name">Name</label>
          <input
            id="customer-name"
            minLength="2"
            required
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
          />
        </div>
        <div>
          <label htmlFor="customer-mobile">Mobile</label>
          <input
            id="customer-mobile"
            type="tel"
            inputMode="numeric"
            pattern="[6-9][0-9]{9}"
            required
            value={form.mobile}
            onChange={(event) =>
              setForm({
                ...form,
                mobile: event.target.value.replace(/\D/g, "").slice(0, 10),
              })
            }
          />
        </div>
        <div>
          <label htmlFor="customer-metal">Metal</label>
          <select
            id="customer-metal"
            value={form.metal}
            onChange={(event) => {
              const metal = event.target.value;
              setForm({ ...form, metal, quality: QUALITIES[metal][0] });
            }}
          >
            {METALS.map((metal) => <option key={metal}>{metal}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="customer-quality">Quality</label>
          <select
            id="customer-quality"
            value={form.quality}
            onChange={(event) => setForm({ ...form, quality: event.target.value })}
          >
            {QUALITIES[form.metal].map((quality) => (
              <option key={quality}>{quality}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="customer-weight">Weight (grams)</label>
          <input
            id="customer-weight"
            type="number"
            min="0"
            step="any"
            required
            value={form.weight}
            onChange={(event) => setForm({ ...form, weight: event.target.value })}
          />
        </div>
        <div className="full">
          <label htmlFor="customer-address">Address</label>
          <input
            id="customer-address"
            required
            value={form.address}
            onChange={(event) => setForm({ ...form, address: event.target.value })}
          />
        </div>
        <div className="full">
          <button className="btn" type="submit">Add customer</button>
        </div>
        {error && <p className="err full" role="alert">{error}</p>}
        {message && <p className="okmsg full">{message}</p>}
      </form>

      <h2>Saved customers ({customers.length})</h2>
      {customers.length === 0 ? (
        <p className="empty-customers">No customers saved yet.</p>
      ) : (
        <div className="customer-table-wrap">
          <table className="customer-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Mobile</th>
                <th>Address</th>
                <th>Metal</th>
                <th>Quality</th>
                <th>Weight</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((customer) => (
                <tr key={customer.id}>
                  <td>{customer.name}</td>
                  <td><a href={`tel:${customer.mobile}`}>{customer.mobile}</a></td>
                  <td>{customer.address}</td>
                  <td>{customer.metal}</td>
                  <td>{customer.quality}</td>
                  <td>{customer.weight} g</td>
                  <td>
                    <button
                      className="btn small ghost"
                      type="button"
                      onClick={() => removeCustomer(customer)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
