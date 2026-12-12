import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

const HASH_NAME = "customers";

function redisConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url, token } : null;
}

async function redisCommand(command) {
  const config = redisConfig();
  const response = await fetch(config.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok || result.error) {
    throw new Error("Customer database request failed");
  }
  return result.result;
}

function localFile() {
  return path.join(process.cwd(), "data", "customers.json");
}

async function readLocalCustomers() {
  try {
    return JSON.parse(await readFile(localFile(), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

async function writeLocalCustomers(customers) {
  const file = localFile();
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(customers, null, 2)}\n`, "utf8");
}

async function listStoredCustomers() {
  const config = redisConfig();
  if (config) {
    const values = await redisCommand(["HVALS", HASH_NAME]);
    return values.map((value) => JSON.parse(value));
  }
  if (process.env.VERCEL) throw new Error("Database not configured");
  return readLocalCustomers();
}

export async function listCustomers() {
  const customers = await listStoredCustomers();
  return customers.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export async function addCustomer(customer) {
  const config = redisConfig();
  if (config) {
    await redisCommand([
      "HSET",
      HASH_NAME,
      customer.id,
      JSON.stringify(customer),
    ]);
    return;
  }
  if (process.env.VERCEL) throw new Error("Database not configured");

  const customers = await readLocalCustomers();
  customers.push(customer);
  await writeLocalCustomers(customers);
}

export async function updateCustomer(customer) {
  const config = redisConfig();
  if (config) {
    await redisCommand([
      "HSET",
      HASH_NAME,
      customer.id,
      JSON.stringify(customer),
    ]);
    return;
  }
  if (process.env.VERCEL) throw new Error("Database not configured");

  const customers = await readLocalCustomers();
  const index = customers.findIndex((saved) => saved.id === customer.id);
  if (index === -1) return false;
  customers[index] = customer;
  await writeLocalCustomers(customers);
  return true;
}

export async function deleteCustomer(id) {
  const config = redisConfig();
  if (config) {
    return (await redisCommand(["HDEL", HASH_NAME, id])) > 0;
  }
  if (process.env.VERCEL) throw new Error("Database not configured");

  const customers = await readLocalCustomers();
  const remaining = customers.filter((customer) => customer.id !== id);
  if (remaining.length === customers.length) return false;
  await writeLocalCustomers(remaining);
  return true;
}
