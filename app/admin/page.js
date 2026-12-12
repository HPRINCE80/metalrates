"use client";

import { Fragment, useEffect, useState } from "react";
import { METALS } from "@/lib/metals";

const formatPrice = (price) =>
  price == null
    ? "—"
    : new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2,
      }).format(price);

const emptyForm = {
  name: "",
  mobile: "",
  address: "",
  metal: METALS[0],
  productName: "",
  weight: "",
  price: "",
  paidAmount: "",
  commitmentDate: "",
  saleNote: "",
  transactionType: "sale",
  principalAmount: "",
  interestRate: "",
  loanStartDate: "",
  loanDueDate: "",
};

const inr = (value) =>
  value == null
    ? "—"
    : new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2,
      }).format(value);

const dateInputValue = (date = new Date()) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");

const latestSale = (customer) => {
  if (customer.sales?.length) return customer.sales[0];
  if (customer.productName) {
    return {
      id: "legacy",
      soldAt: customer.createdAt,
      metal: customer.metal,
      productName: customer.productName,
      weight: customer.weight,
      totalAmount: customer.price,
      paidAmount: customer.price,
      remainingAmount: 0,
      commitmentDate: null,
      payments: [],
    };
  }
  return null;
};

const customerSales = (customer) =>
  customer.sales?.length ? customer.sales : [latestSale(customer)].filter(Boolean);

export default function AdminPage() {
  const [customers, setCustomers] = useState([]);
  const [unlocked, setUnlocked] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [search, setSearch] = useState("");
  const [customerFilter, setCustomerFilter] = useState("all");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLocking, setIsLocking] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [expandedId, setExpandedId] = useState("");
  const [payment, setPayment] = useState({
    saleId: "",
    amount: "",
    paidAt: "",
    note: "",
  });
  const [savingPayment, setSavingPayment] = useState(false);

  function lock() {
    setUnlocked(false);
    setCustomers([]);
    setSearch("");
    setPasscode("");
    setError("");
    setMessage("");
  }

  function handleUnauthorized(response) {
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
    setIsLoggingIn(true);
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
      if (handleUnauthorized(customersResponse)) {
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
    } finally {
      setIsLoggingIn(false);
    }
  }

  async function logout() {
    setError("");
    setIsLocking(true);
    try {
      const response = await fetch("/api/admin/login", { method: "DELETE" });
      if (!response.ok) throw new Error("Unable to lock the customer area.");
      lock();
    } catch (err) {
      setError(err.message || "Unable to lock the customer area.");
    } finally {
      setIsLocking(false);
    }
  }

  async function addCustomer(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    setIsSaving(true);
    try {
      const response = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          paidAmount: form.transactionType === "loan" ? 0 : Number(form.paidAmount || 0),
          weight: Number(form.weight),
          price: form.price === "" ? null : Number(form.price),
        }),
      });
      if (handleUnauthorized(response)) return;
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to add customer.");

      setCustomers((current) =>
        [data.customer, ...current.filter((saved) => saved.id !== data.customer.id)],
      );
      setForm(emptyForm);
      setMessage(`Sale saved for ${data.customer.name}.`);
    } catch (err) {
      setError(err.message || "Unable to add customer.");
    } finally {
      setIsSaving(false);
    }
  }

  async function removeCustomer(customer) {
    if (!window.confirm(`Delete ${customer.name} from your customer book?`)) return;
    setError("");
    setMessage("");
    setDeletingId(customer.id);
    try {
      const response = await fetch(
        `/api/customers?id=${encodeURIComponent(customer.id)}`,
        { method: "DELETE" },
      );
      if (handleUnauthorized(response)) return;
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to delete customer.");
      setCustomers((current) =>
        current.filter((saved) => saved.id !== customer.id),
      );
      setMessage(`${customer.name} was deleted.`);
    } catch (err) {
      setError(err.message || "Unable to delete customer.");
    } finally {
      setDeletingId("");
    }
  }

  async function recordPayment(customer, sale) {
    if (!payment.amount || Number(payment.amount) <= 0) {
      setError("Enter a valid payment amount.");
      return;
    }
    setError("");
    setMessage("");
    setSavingPayment(true);
    try {
      const response = await fetch("/api/customers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: customer.id,
          saleId: sale.id,
          amount: Number(payment.amount),
          paidAt: payment.paidAt,
          note: payment.note,
        }),
      });
      if (handleUnauthorized(response)) return;
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to record payment.");
      setCustomers((current) =>
        [data.customer, ...current.filter((saved) => saved.id !== customer.id)],
      );
      setPayment({ saleId: "", amount: "", paidAt: "", note: "" });
      setMessage(`Payment recorded for ${customer.name}.`);
    } catch (err) {
      setError(err.message || "Unable to record payment.");
    } finally {
      setSavingPayment(false);
    }
  }

  const normalizedSearch = search.trim().toLocaleLowerCase();
  const todayDate = dateInputValue();
  const filteredCustomers = customers.filter((customer) =>
    (customerFilter === "all" ||
      customerSales(customer).some((sale) => {
        const hasBalance = Number(sale.remainingAmount) > 0;
        if (customerFilter === "due") return hasBalance;
        return hasBalance && sale.commitmentDate && sale.commitmentDate < todayDate;
      })) &&
    [
      customer.name,
      customer.mobile,
      customer.address,
      customer.productName,
      ...customerSales(customer).flatMap((sale) =>
        [sale.productName, sale.metal, sale.note, sale.commitmentDate],
      ),
    ].some((value) =>
      String(value || "").toLocaleLowerCase().includes(normalizedSearch),
    ),
  );
  const matchedCustomer = form.mobile.length === 10
    ? customers.find((customer) => customer.mobile === form.mobile)
    : null;
  const outstandingCustomers = customers.filter((customer) =>
    customerSales(customer).some((sale) => Number(sale.remainingAmount) > 0),
  ).length;
  const overdueCustomers = customers.filter((customer) =>
    customerSales(customer).some(
      (sale) =>
        Number(sale.remainingAmount) > 0 &&
        sale.commitmentDate &&
        sale.commitmentDate < todayDate,
    ),
  ).length;

  return (
    <main className="wrap admin-wrap">
      <header className="admin-topbar">
        <a className="admin-brand" href="/">
          <span className="admin-brand-mark" aria-hidden="true">M</span>
          <span>
            <strong>Metal Rates</strong>
            <small>Customer area</small>
          </span>
        </a>
        <div className="admin-topbar-actions">
          <a className="btn ghost" href="/">Back to rates</a>
          {unlocked && (
            <button
              className="btn ghost"
              type="button"
              onClick={logout}
              disabled={isLocking}
            >
              {isLocking ? "Locking…" : "Lock"}
            </button>
          )}
        </div>
      </header>

      {!unlocked ? (
        <section className="passcode-card">
          <div className="passcode-icon" aria-hidden="true">↗</div>
          <p className="admin-eyebrow">PRIVATE WORKSPACE</p>
          <h1>Welcome back</h1>
          <p className="passcode-copy">
              Enter your passcode to open your customer book.
          </p>
          <form className="passcode-form" onSubmit={unlock}>
            <label htmlFor="admin-passcode">Admin passcode</label>
            <input
              id="admin-passcode"
              type="password"
              autoComplete="current-password"
              value={passcode}
              onChange={(event) => setPasscode(event.target.value)}
              placeholder="Enter your passcode"
              required
            />
            {error && <p className="err" role="alert">{error}</p>}
            <button className="btn" type="submit" disabled={isLoggingIn}>
              {isLoggingIn ? "Checking passcode…" : "Unlock customer area"}
            </button>
          </form>
          <p className="passcode-footnote">Your customer details stay private.</p>
        </section>
      ) : (
        <>
          <section className="admin-page-heading">
            <div>
              <p className="admin-eyebrow">CUSTOMER DIRECTORY</p>
              <h1>Your customer book</h1>
              <p>Add customer details and find them quickly when they return.</p>
            </div>
            <div className="customer-count-card" aria-label={`${customers.length} saved customers`}>
              <strong>{customers.length}</strong>
              <span>{customers.length === 1 ? "customer saved" : "customers saved"}</span>
            </div>
          </section>

          {(error || message) && (
            <div className="admin-feedback">
              {error && <p className="err" role="alert">{error}</p>}
              {message && <p className="okmsg" role="status">{message}</p>}
            </div>
          )}

          <section className="admin-section" aria-labelledby="add-customer-heading">
            <div className="admin-section-heading">
              <div>
                <h2 id="add-customer-heading">Add sale / customer</h2>
                <p>
                  {form.transactionType === "loan"
                    ? "Record metal kept as collateral, loan principal, and interest terms."
                    : "Save customer details and add a product purchase to their history."}
                </p>
              </div>
            </div>
            <form className="cform" onSubmit={addCustomer}>
              <div className="admin-field full">
                <label htmlFor="transaction-type">Transaction type</label>
                <select
                  id="transaction-type"
                  value={form.transactionType}
                  onChange={(event) => setForm({ ...form, transactionType: event.target.value })}
                >
                  <option value="sale">Product sale / purchase</option>
                  <option value="loan">Metal girvi / interest loan</option>
                </select>
              </div>
              <div className="admin-field">
                <label htmlFor="customer-name">Customer name</label>
                <input
                  id="customer-name"
                  autoComplete="name"
                  minLength="2"
                  placeholder="e.g. Ananya Sharma"
                  required
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                />
              </div>
              <div className="admin-field">
                <label htmlFor="customer-mobile">Mobile number</label>
                <input
                  id="customer-mobile"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  pattern="[6-9][0-9]{9}"
                  placeholder="10-digit mobile number"
                  required
                  value={form.mobile}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      mobile: event.target.value.replace(/\D/g, "").slice(0, 10),
                    })
                  }
                />
                {matchedCustomer ? (
                  <small className="customer-match">
                    Found {matchedCustomer.name}. This transaction will be added to their history.
                    {" "}
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          name: matchedCustomer.name,
                          address: matchedCustomer.address,
                        })
                      }
                    >
                      Use saved details
                    </button>
                  </small>
                ) : (
                  <small>Indian mobile number, without country code.</small>
                )}
              </div>
              <div className="admin-field">
                <label htmlFor="customer-metal">Metal</label>
                <select
                  id="customer-metal"
                  value={form.metal}
                  onChange={(event) => setForm({ ...form, metal: event.target.value })}
                >
                  {METALS.map((metal) => <option key={metal}>{metal}</option>)}
                </select>
              </div>
              {form.transactionType === "loan" && (
                <>
                  <p className="loan-help full">
                    Interest is simple annual interest. On repayments, accrued interest is paid first,
                    then the remaining amount reduces principal.
                  </p>
                  <div className="admin-field">
                    <label htmlFor="principal-amount">Loan principal <span>(INR)</span></label>
                    <input
                      id="principal-amount"
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      value={form.principalAmount}
                      onChange={(event) => setForm({ ...form, principalAmount: event.target.value })}
                    />
                  </div>
                  <div className="admin-field">
                    <label htmlFor="interest-rate">Annual simple interest <span>(%)</span></label>
                    <input
                      id="interest-rate"
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={form.interestRate}
                      onChange={(event) => setForm({ ...form, interestRate: event.target.value })}
                    />
                  </div>
                  <div className="admin-field">
                    <label htmlFor="loan-start-date">Loan start date</label>
                    <input
                      id="loan-start-date"
                      type="date"
                      value={form.loanStartDate}
                      onChange={(event) => setForm({ ...form, loanStartDate: event.target.value })}
                    />
                  </div>
                  <div className="admin-field">
                    <label htmlFor="loan-due-date">Loan due date</label>
                    <input
                      id="loan-due-date"
                      type="date"
                      value={form.loanDueDate}
                      onChange={(event) => setForm({ ...form, loanDueDate: event.target.value })}
                    />
                  </div>
                </>
              )}
              <div className="admin-field">
                <label htmlFor="customer-product">
                  {form.transactionType === "loan" ? "Collateral item" : "Product name"}
                </label>
                <input
                  id="customer-product"
                  minLength="2"
                  placeholder={form.transactionType === "loan"
                    ? "e.g. Gold chain kept as collateral"
                    : "e.g. Gold chain, silver ring"}
                  required
                  value={form.productName}
                  onChange={(event) =>
                    setForm({ ...form, productName: event.target.value })
                  }
                />
              </div>
              <div className="admin-field">
                <label htmlFor="customer-weight">
                  {form.transactionType === "loan" ? "Collateral weight" : "Weight"} <span>(grams)</span>
                </label>
                <input
                  id="customer-weight"
                  type="number"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  placeholder="e.g. 10"
                  required
                  value={form.weight}
                  onChange={(event) => setForm({ ...form, weight: event.target.value })}
                />
              </div>
              {form.transactionType === "sale" && (
                <div className="admin-field">
                <label htmlFor="customer-price">Price <span>(INR, optional)</span></label>
                <input
                  id="customer-price"
                  type="number"
                  min="0.01"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="Enter product price"
                  value={form.price}
                  onChange={(event) => setForm({ ...form, price: event.target.value })}
                />
                <small>Enter the full product price, if known.</small>
                </div>
              )}
              {form.transactionType === "sale" && (
                <>
                  <div className="admin-field">
                    <label htmlFor="paid-amount">Amount received <span>(INR)</span></label>
                    <input
                      id="paid-amount"
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      placeholder="Amount received"
                      value={form.paidAmount}
                      onChange={(event) => setForm({ ...form, paidAmount: event.target.value })}
                    />
                    <small>Leave blank if no payment has been received yet.</small>
                  </div>
                  <div className="admin-field">
                    <label htmlFor="commitment-date">Payment due date</label>
                    <input
                      id="commitment-date"
                      type="date"
                      value={form.commitmentDate}
                      onChange={(event) => setForm({ ...form, commitmentDate: event.target.value })}
                    />
                  </div>
                </>
              )}
              <div className="admin-field full">
                <label htmlFor="sale-note">
                  {form.transactionType === "loan" ? "Collateral / loan notes" : "Sale note / commitment"}
                </label>
                <textarea
                  id="sale-note"
                  placeholder={form.transactionType === "loan"
                    ? "Add collateral description or agreement notes"
                    : "Example: ₹20,000 due after 15 days"}
                  rows="2"
                  value={form.saleNote}
                  onChange={(event) => setForm({ ...form, saleNote: event.target.value })}
                />
              </div>
              <div className="admin-field full">
                <label htmlFor="customer-address">Address</label>
                <textarea
                  id="customer-address"
                  autoComplete="street-address"
                  placeholder="Street, area, city"
                  rows="2"
                  required
                  value={form.address}
                  onChange={(event) => setForm({ ...form, address: event.target.value })}
                />
              </div>
              <div className="admin-form-actions full">
                <span>
                  {matchedCustomer
                    ? "This record will be added to the existing customer's history."
                    : "An existing mobile number automatically keeps all records together."}
                </span>
                <button className="btn" type="submit" disabled={isSaving}>
                  {isSaving
                    ? "Saving…"
                    : form.transactionType === "loan"
                      ? "Save loan"
                      : "Save sale"}
                </button>
              </div>
            </form>
          </section>

          <section className="admin-section customer-section" aria-labelledby="customer-list-heading">
            <div className="admin-section-heading customer-list-heading">
              <div>
                <h2 id="customer-list-heading">Saved customers</h2>
                <p>
                  {search
                    ? `${filteredCustomers.length} of ${customers.length} shown`
                    : `${customers.length} customers · ${outstandingCustomers} with balance · ${overdueCustomers} overdue`}
                </p>
              </div>
              {customers.length > 0 && (
                <div className="customer-search">
                  <label htmlFor="customer-search">Search customers</label>
                  <input
                    id="customer-search"
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Name, mobile, product, or address"
                  />
                </div>
              )}
            </div>
            {customers.length > 0 && (
              <div className="customer-filters" role="group" aria-label="Filter customers">
                {[
                  { id: "all", label: `All (${customers.length})` },
                  { id: "due", label: `With balance (${outstandingCustomers})` },
                  { id: "overdue", label: `Overdue (${overdueCustomers})` },
                ].map((filter) => (
                  <button
                    className={customerFilter === filter.id ? "filter-chip active" : "filter-chip"}
                    type="button"
                    key={filter.id}
                    aria-pressed={customerFilter === filter.id}
                    onClick={() => setCustomerFilter(filter.id)}
                  >
                    {filter.label}
                  </button>
                ))}
              </div>
            )}

            {customers.length === 0 ? (
              <div className="customer-empty">
                <span className="empty-icon" aria-hidden="true">＋</span>
                <strong>Your customer book is ready</strong>
                <p>Add your first customer using the form above.</p>
              </div>
            ) : filteredCustomers.length === 0 ? (
              <div className="customer-empty">
                <strong>
                  {customerFilter === "overdue"
                    ? "No overdue balances"
                    : customerFilter === "due"
                      ? "No customers with a balance"
                      : "No customers found"}
                </strong>
                <p>
                  {customerFilter === "all"
                    ? "Try a different name, mobile number, product, or address."
                    : "Choose All customers to view the full customer book."}
                </p>
              </div>
            ) : (
              <div className="customer-table-wrap">
                <table className="customer-table">
                  <thead>
                    <tr>
                      <th scope="col">Customer</th>
                      <th scope="col">Mobile</th>
                      <th scope="col">Address</th>
                      <th scope="col">Latest transaction</th>
                      <th scope="col">Paid</th>
                      <th scope="col">Remaining</th>
                      <th scope="col">Commitment</th>
                      <th scope="col"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCustomers.map((customer) => {
                      const sale = latestSale(customer);
                      const allSales = customerSales(customer);
                      return (
                        <Fragment key={customer.id}>
                          <tr key={customer.id}>
                            <td className="customer-name-cell">{customer.name}</td>
                            <td><a href={`tel:${customer.mobile}`}>{customer.mobile}</a></td>
                            <td className="customer-address-cell">{customer.address}</td>
                            <td className="customer-product-cell">
                              {sale ? `${sale.productName} · ${sale.weight} g ${sale.metal || ""}` : "—"}
                            </td>
                            <td className="customer-price">{inr(sale?.paidAmount)}</td>
                            <td className={sale?.remainingAmount > 0 ? "customer-due" : "customer-price"}>
                              {sale?.transactionType === "loan"
                                ? `Principal ${inr(sale.remainingPrincipal)} · Interest ${inr(sale.remainingInterest)}`
                                : inr(sale?.remainingAmount)}
                            </td>
                            <td>
                              {sale?.commitmentDate
                                ? new Date(`${sale.commitmentDate}T12:00:00`).toLocaleDateString("en-IN")
                                : "—"}
                            </td>
                            <td className="customer-actions">
                              <button
                                className="btn small"
                                type="button"
                                onClick={() => setExpandedId(expandedId === customer.id ? "" : customer.id)}
                              >
                                {expandedId === customer.id ? "Hide history" : "View history"}
                              </button>
                              <button
                                className="btn small danger"
                                type="button"
                                onClick={() => removeCustomer(customer)}
                                disabled={deletingId === customer.id}
                              >
                                {deletingId === customer.id ? "Deleting…" : "Delete"}
                              </button>
                            </td>
                          </tr>
                          {expandedId === customer.id && (
                            <tr key={`${customer.id}-history`} className="customer-history-row">
                              <td colSpan="8">
                                <div className="customer-history">
                                  {allSales.map((historySale) => (
                                    <article className="sale-card" key={historySale.id}>
                                      <div className="sale-card-heading">
                                        <div>
                                          <strong>{historySale.productName}</strong>
                                          <span>
                                            {historySale.weight} g · {historySale.metal} ·{" "}
                                            {historySale.soldAt
                                              ? new Date(historySale.soldAt).toLocaleDateString("en-IN")
                                              : "Previous record"}
                                          </span>
                                        </div>
                                        <div className="sale-amounts">
                                          <span>Total <strong>{inr(historySale.totalAmount)}</strong></span>
                                          <span>Paid <strong>{inr(historySale.paidAmount)}</strong></span>
                                          {historySale.transactionType === "loan" ? (
                                            <>
                                              <span>Principal due <strong>{inr(historySale.remainingPrincipal)}</strong></span>
                                              <span>Interest due <strong>{inr(historySale.remainingInterest)}</strong></span>
                                            </>
                                          ) : (
                                            <span>Due <strong>{inr(historySale.remainingAmount)}</strong></span>
                                          )}
                                        </div>
                                      </div>
                                      {historySale.note && <p className="sale-note">{historySale.note}</p>}
                                      {historySale.commitmentDate && (
                                        <p className="sale-date">
                                          Commitment: {new Date(`${historySale.commitmentDate}T12:00:00`).toLocaleDateString("en-IN")}
                                        </p>
                                      )}
                                      <div className="payment-history">
                                        <strong>Payment history</strong>
                                        {historySale.payments?.length ? (
                                          <ul>
                                            {historySale.payments.map((item) => (
                                              <li key={item.id}>
                                                <span>{inr(item.amount)}</span>
                                                <span>
                                                  {item.paidAt
                                                    ? new Date(item.paidAt).toLocaleDateString("en-IN")
                                                    : "—"}
                                                </span>
                                                <span>
                                                  {item.principalAmount != null
                                                    ? `Principal ${inr(item.principalAmount)} · Interest ${inr(item.interestAmount)}`
                                                    : (item.note || "Payment")}
                                                  {item.note ? ` · ${item.note}` : ""}
                                                </span>
                                              </li>
                                            ))}
                                          </ul>
                                        ) : (
                                          <p>No payments recorded.</p>
                                        )}
                                      </div>
                                      {historySale.remainingAmount > 0 && (
                                        payment.saleId === historySale.id ? (
                                          <div className="payment-form">
                                            <input
                                              type="number"
                                              min="0.01"
                                              step="0.01"
                                              aria-label="Payment amount in rupees"
                                              placeholder="Payment amount"
                                              value={payment.amount}
                                              onChange={(event) => setPayment({ ...payment, amount: event.target.value })}
                                            />
                                            <input
                                              type="date"
                                              aria-label="Payment date"
                                              value={payment.paidAt}
                                              onChange={(event) => setPayment({ ...payment, paidAt: event.target.value })}
                                            />
                                            <input
                                              type="text"
                                              aria-label="Payment note"
                                              placeholder="Payment note"
                                              value={payment.note}
                                              onChange={(event) => setPayment({ ...payment, note: event.target.value })}
                                            />
                                            <button
                                              className="btn small"
                                              type="button"
                                              onClick={() => recordPayment(customer, historySale)}
                                              disabled={savingPayment}
                                            >
                                              {savingPayment ? "Saving…" : "Record"}
                                            </button>
                                            <button
                                              className="btn small ghost"
                                              type="button"
                                              onClick={() => setPayment({ saleId: "", amount: "", paidAt: "", note: "" })}
                                            >
                                              Cancel
                                            </button>
                                          </div>
                                        ) : (
                                          <button
                                            className="btn small"
                                            type="button"
                                            onClick={() => setPayment({
                                              saleId: historySale.id,
                                              amount: "",
                                            paidAt: dateInputValue(),
                                              note: "",
                                            })}
                                          >
                                            Record payment
                                          </button>
                                        )
                                      )}
                                    </article>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
