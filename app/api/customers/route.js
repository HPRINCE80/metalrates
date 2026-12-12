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

  try {
    const now = new Date().toISOString();
    const customers = await listCustomers();
    const existing = customers.find((customer) => customer.mobile === mobile);
    const sale = {
      id: randomUUID(),
      soldAt: now,
      metal,
      productName,
      weight,
      totalAmount: price,
      paidAmount,
      remainingAmount: price == null ? null : Math.max(0, price - paidAmount),
      commitmentDate: commitmentDate || null,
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
