import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { isAuthed } from "@/lib/auth";
import {
  addCustomer,
  deleteCustomer,
  listCustomers,
  updateCustomer,
} from "@/lib/store";
import { METALS } from "@/lib/metals";

export const dynamic = "force-dynamic";

function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

function serverError(error) {
  if (error.message === "Database not configured") {
    return NextResponse.json({ error: "Database not configured" }, { status: 500 });
  }

  function accruedSimpleInterest(sale, at = new Date()) {
    if (sale.transactionType !== "loan") return 0;
    const principal = Number(sale.remainingPrincipal);
    if (!Number.isFinite(principal) || principal <= 0) return 0;
    const rate = Number(sale.interestRate);
    const start = new Date(`${sale.loanStartDate || sale.soldAt.slice(0, 10)}T12:00:00.000Z`);
    if (!Number.isFinite(rate) || !Number.isFinite(start.getTime())) return 0;
    const days = Math.max(0, Math.floor((at.getTime() - start.getTime()) / 86400000));
    return principal * rate * days / (365 * 100);
  }
  return NextResponse.json({ error: "Unable to access customers" }, { status: 500 });
}

export async function GET() {
  if (!isAuthed()) return unauthorized();
  try {
    return NextResponse.json({ customers: await listCustomers() });
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(request) {
  if (!isAuthed()) return unauthorized();

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid customer data" }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const mobile =
    typeof body.mobile === "string" ? body.mobile.replace(/\D/g, "") : "";
  const address = typeof body.address === "string" ? body.address.trim() : "";
  const metal = body.metal;
  const productName =
    typeof body.productName === "string" ? body.productName.trim() : "";
  const weight = Number(body.weight);
  const priceProvided =
    body.price !== null && body.price !== undefined && body.price !== "";
  const price = priceProvided ? Number(body.price) : null;
  const paidProvided =
    body.paidAmount !== null &&
    body.paidAmount !== undefined &&
    body.paidAmount !== "";
  const paidAmount = paidProvided ? Number(body.paidAmount) : 0;
  const commitmentDate =
    typeof body.commitmentDate === "string" ? body.commitmentDate : "";
  const saleNote =
    typeof body.saleNote === "string" ? body.saleNote.trim() : "";
  const transactionType =
    body.transactionType === "loan" ? "loan" : "sale";
  const interestRate =
    transactionType === "loan" ? Number(body.interestRate) : 0;
  const principalAmount =
    transactionType === "loan" ? Number(body.principalAmount) : price;
  const loanStartDate =
    typeof body.loanStartDate === "string" ? body.loanStartDate : "";
  const loanDueDate =
    typeof body.loanDueDate === "string" ? body.loanDueDate : commitmentDate;

  if (name.length < 2) {
    return NextResponse.json(
      { error: "Name must be at least 2 characters." },
      { status: 400 },
    );
  }
  if (!/^[6-9]\d{9}$/.test(mobile)) {
    return NextResponse.json(
      { error: "Enter a valid 10-digit Indian mobile number." },
      { status: 400 },
    );
  }
  if (!address) {
    return NextResponse.json(
      { error: "Address is required." },
      { status: 400 },
    );
  }
  if (productName.length < 2) {
    return NextResponse.json(
      { error: "Product name must be at least 2 characters." },
      { status: 400 },
    );
  }
  if (!METALS.includes(metal)) {
    return NextResponse.json({ error: "Choose Gold or Silver." }, { status: 400 });
  }
  if (!Number.isFinite(weight) || weight <= 0) {
    return NextResponse.json(
      { error: "Weight must be a number greater than 0." },
      { status: 400 },
    );
  }
  if (
    priceProvided &&
    ((typeof body.price !== "number" && typeof body.price !== "string") ||
      !Number.isFinite(price) ||
      price <= 0)
  ) {
    return NextResponse.json(
      { error: "Price must be greater than 0 or left blank." },
      { status: 400 },
    );
  }
  if (
    !paidProvided
      ? false
      : !Number.isFinite(paidAmount) ||
        paidAmount < 0 ||
        paidAmount > (price || Number.POSITIVE_INFINITY)
  ) {
    return NextResponse.json(
      { error: "Paid amount must be between 0 and the product price." },
      { status: 400 },
    );
  }
  if (commitmentDate && !/^\d{4}-\d{2}-\d{2}$/.test(commitmentDate)) {
    return NextResponse.json(
      { error: "Enter a valid commitment date." },
      { status: 400 },
    );
  }
  if (transactionType === "loan") {
    if (
      !Number.isFinite(principalAmount) ||
      principalAmount <= 0
    ) {
      return NextResponse.json(
        { error: "Loan principal must be greater than 0." },
        { status: 400 },
      );
    }
    if (
      !Number.isFinite(interestRate) ||
      interestRate < 0
    ) {
      return NextResponse.json(
        { error: "Enter a valid annual simple interest rate." },
        { status: 400 },
      );
    }
    if (
      (loanStartDate && !/^\d{4}-\d{2}-\d{2}$/.test(loanStartDate)) ||
      (loanDueDate && !/^\d{4}-\d{2}-\d{2}$/.test(loanDueDate))
    ) {
      return NextResponse.json(
        { error: "Enter valid loan start and due dates." },
        { status: 400 },
      );
    }
    if (paidAmount > principalAmount) {
      return NextResponse.json(
        { error: "Initial payment cannot be more than the loan principal." },
        { status: 400 },
      );
    }
  }

  try {
    const now = new Date().toISOString();
    const customers = await listCustomers();
    const existing = customers.find((customer) => customer.mobile === mobile);
    const sale = {
      id: randomUUID(),
      soldAt: now,
      transactionType,
      metal,
      productName,
      weight,
      totalAmount: transactionType === "loan" ? principalAmount : price,
      principalAmount: transactionType === "loan" ? principalAmount : null,
      interestRate: transactionType === "loan" ? interestRate : null,
      interestType: transactionType === "loan" ? "simple-annual" : null,
      loanStartDate: transactionType === "loan" ? (loanStartDate || now.slice(0, 10)) : null,
      loanDueDate: transactionType === "loan" ? (loanDueDate || null) : null,
      principalPaid: transactionType === "loan" ? Math.min(principalAmount, paidAmount) : null,
      interestPaid: transactionType === "loan" ? 0 : null,
      remainingPrincipal:
        transactionType === "loan" ? Math.max(0, principalAmount - paidAmount) : null,
      remainingInterest: transactionType === "loan" ? 0 : null,
      paidAmount: transactionType === "loan" ? Math.min(principalAmount, paidAmount) : paidAmount,
      remainingAmount:
        transactionType === "loan"
          ? Math.max(0, principalAmount - paidAmount)
          : price == null
            ? null
            : Math.max(0, price - paidAmount),
      commitmentDate: commitmentDate || (transactionType === "loan" ? loanDueDate : null),
      note: saleNote,
      payments: paidAmount > 0
        ? [{ id: randomUUID(), paidAt: now, amount: paidAmount, note: "Initial payment" }]
        : [],
    };

    if (existing) {
      const customer = {
        ...existing,
        name,
        address,
        updatedAt: now,
        sales: [sale, ...(existing.sales || [])],
      };
      await updateCustomer(customer);
      return NextResponse.json({ customer, sale }, { status: 201 });
    }

    const customer = {
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      name,
      mobile,
      address,
      sales: [sale],
    };
    await addCustomer(customer);
    return NextResponse.json({ customer, sale }, { status: 201 });
  } catch (error) {
    return serverError(error);
  }
}

export async function PATCH(request) {
  if (!isAuthed()) return unauthorized();

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const customerId =
    typeof body.customerId === "string" ? body.customerId : "";
  const saleId = typeof body.saleId === "string" ? body.saleId : "";
  const amount = Number(body.amount);
  const paidAt =
    typeof body.paidAt === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.paidAt)
      ? new Date(`${body.paidAt}T12:00:00.000Z`).toISOString()
      : new Date().toISOString();
  const note = typeof body.note === "string" ? body.note.trim() : "";

  if (!customerId || !saleId) {
    return NextResponse.json(
      { error: "Customer and sale are required." },
      { status: 400 },
    );
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json(
      { error: "Payment amount must be greater than 0." },
      { status: 400 },
    );
  }

  try {
    const customer = (await listCustomers()).find((item) => item.id === customerId);
    if (!customer) {
      return NextResponse.json({ error: "Customer not found." }, { status: 404 });
    }
    const sales = customer.sales || [];
    const saleIndex = sales.findIndex((sale) => sale.id === saleId);
    if (saleIndex === -1) {
      return NextResponse.json({ error: "Sale not found." }, { status: 404 });
    }
    const sale = sales[saleIndex];
    if (sale.transactionType === "loan") {
      const paymentDate = paidAt ? new Date(paidAt) : new Date();
      const remainingPrincipal = Number(sale.remainingPrincipal ?? sale.principalAmount);
      if (!Number.isFinite(remainingPrincipal) || remainingPrincipal <= 0) {
        return NextResponse.json(
          { error: "This loan principal has already been paid." },
          { status: 400 },
        );
      }
      const accruedInterest = accruedSimpleInterest(
        { ...sale, remainingPrincipal },
        paymentDate,
      );
      const remainingInterest = Math.max(
        0,
        accruedInterest - Number(sale.interestPaid || 0),
      );
      const totalDue = remainingPrincipal + remainingInterest;
      if (amount > totalDue) {
        return NextResponse.json(
          { error: "Payment cannot be more than principal plus interest due." },
          { status: 400 },
        );
      }

      const interestAmount = Math.min(amount, remainingInterest);
      const principalAmountPaid = amount - interestAmount;
      const interestPaid = Number(sale.interestPaid || 0) + interestAmount;
      const principalPaid =
        Number(sale.principalPaid || 0) + principalAmountPaid;
      const nextRemainingPrincipal =
        Math.max(0, remainingPrincipal - principalAmountPaid);
      const nextRemainingInterest =
        Math.max(0, remainingInterest - interestAmount);
      const updatedSale = {
        ...sale,
        principalPaid,
        interestPaid,
        remainingPrincipal: nextRemainingPrincipal,
        remainingInterest: nextRemainingInterest,
        paidAmount: principalPaid + interestPaid,
        remainingAmount: nextRemainingPrincipal + nextRemainingInterest,
        payments: [
          ...(sale.payments || []),
          {
            id: randomUUID(),
            paidAt,
            amount,
            principalAmount: principalAmountPaid,
            interestAmount,
            note,
          },
        ],
      };
      const updatedCustomer = {
        ...customer,
        updatedAt: new Date().toISOString(),
        sales: sales.map((item, index) =>
          index === saleIndex ? updatedSale : item),
      };
      await updateCustomer(updatedCustomer);
      return NextResponse.json({ customer: updatedCustomer, sale: updatedSale });
    }

    if (sale.remainingAmount != null && amount > sale.remainingAmount) {
      return NextResponse.json(
        { error: "Payment cannot be more than the remaining amount." },
        { status: 400 },
      );
    }

    const paidAmount = (sale.paidAmount || 0) + amount;
    const remainingAmount =
      sale.totalAmount == null
        ? null
        : Math.max(0, sale.totalAmount - paidAmount);
    const updatedSale = {
      ...sale,
      paidAmount,
      remainingAmount,
      payments: [
        ...(sale.payments || []),
        { id: randomUUID(), paidAt, amount, note },
      ],
    };
    const updatedCustomer = {
      ...customer,
      updatedAt: new Date().toISOString(),
      sales: sales.map((item, index) => (index === saleIndex ? updatedSale : item)),
    };
    if (!(await updateCustomer(updatedCustomer))) {
      return NextResponse.json({ error: "Unable to update customer." }, { status: 500 });
    }
    return NextResponse.json({ customer: updatedCustomer, sale: updatedSale });
  } catch (error) {
    return serverError(error);
  }
}

export async function DELETE(request) {
  if (!isAuthed()) return unauthorized();

  const id = new URL(request.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Customer id is required." }, { status: 400 });
  }

  try {
    if (!(await deleteCustomer(id))) {
      return NextResponse.json({ error: "Customer not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}
