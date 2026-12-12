import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import { MongoClient } from "mongodb";

const HASH_NAME = "customers";
const COLLECTION_NAME = "customers";
let mongoClient;
let mongoClientPromise;

function mongoConfig() {
  const uri = process.env.MONGO_URI;
  return uri ? { uri, database: process.env.MONGO_DB_NAME || "metalrates" } : null;
}

function mongoClientForServerless() {
  const config = mongoConfig();
  if (!config) return null;
  if (!mongoClientPromise) {
    mongoClient = new MongoClient(config.uri, {
      maxPoolSize: 5,
      minPoolSize: 0,
      maxIdleTimeMS: 20_000,
      connectTimeoutMS: 10_000,
      socketTimeoutMS: 30_000,
      serverSelectionTimeoutMS: 5_000,
    });
    mongoClientPromise = mongoClient.connect();
  }
  return mongoClientPromise;
}

async function mongoCollection() {
  const config = mongoConfig();
  if (!config) return null;
  await mongoClientForServerless();
  return mongoClient.db(config.database).collection(COLLECTION_NAME);
}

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
  const collection = await mongoCollection();
  if (collection) {
    return collection
      .find({}, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .toArray();
  }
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
  const collection = await mongoCollection();
  if (collection) {
    await collection.replaceOne(
      { id: customer.id },
      customer,
      { upsert: true },
    );
    return;
  }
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
  const collection = await mongoCollection();
  if (collection) {
    const result = await collection.replaceOne(
      { id: customer.id },
      customer,
      { upsert: false },
    );
    return result.matchedCount > 0;
  }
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
  const collection = await mongoCollection();
  if (collection) {
    const result = await collection.deleteOne({ id });
    return result.deletedCount > 0;
  }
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
