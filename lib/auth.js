import { createHmac, createHash, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "admin_session";
const SESSION_SECONDS = 8 * 60 * 60;

export function checkPasscode(input) {
  const expected = process.env.ADMIN_PASSCODE;
  if (typeof expected !== "string" || !expected || typeof input !== "string") {
    return false;
  }

  const inputHash = createHash("sha256").update(input).digest();
  const expectedHash = createHash("sha256").update(expected).digest();
  return timingSafeEqual(inputHash, expectedHash);
}

function sessionSignature(expiry) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not configured");
  return createHmac("sha256", secret).update(expiry).digest("hex");
}

export function createSession() {
  const expiry = String(Math.floor(Date.now() / 1000) + SESSION_SECONDS);
  cookies().set(COOKIE_NAME, `${expiry}.${sessionSignature(expiry)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}

export function isAuthed() {
  const value = cookies().get(COOKIE_NAME)?.value;
  if (!value || !process.env.SESSION_SECRET) return false;

  const separator = value.indexOf(".");
  if (separator < 1) return false;

  const expiry = value.slice(0, separator);
  const signature = value.slice(separator + 1);
  if (!/^\d+$/.test(expiry) || Number(expiry) <= Math.floor(Date.now() / 1000)) {
    return false;
  }

  const expected = Buffer.from(sessionSignature(expiry), "hex");
  const actual = Buffer.from(signature, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function destroySession() {
  cookies().delete(COOKIE_NAME);
}
