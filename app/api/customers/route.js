import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { isAuthed } from "@/lib/auth";
import { addCustomer, deleteCustomer, listCustomers } from "@/lib/store";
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

  const customer = {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    name,
    mobile,
    address,
    metal,
    productName,
    weight,
    price,
  };

  try {
    await addCustomer(customer);
    return NextResponse.json({ customer }, { status: 201 });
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
