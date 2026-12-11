import { NextResponse } from "next/server";
import {
  checkPasscode,
  createSession,
  destroySession,
} from "@/lib/auth";

const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const attemptsByIp = new Map();

function getClientIp(request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const ip = getClientIp(request);
  const now = Date.now();
  let attempts = attemptsByIp.get(ip);
  if (!attempts || now - attempts.startedAt >= WINDOW_MS) {
    attempts = { count: 0, startedAt: now };
    attemptsByIp.set(ip, attempts);
  }
  if (attempts.count >= MAX_ATTEMPTS) {
    return NextResponse.json(
      { error: "Too many attempts. Try again in 10 minutes." },
      { status: 429 },
    );
  }

  if (!checkPasscode(body?.passcode)) {
    attempts.count += 1;
    return NextResponse.json({ error: "Wrong passcode" }, { status: 401 });
  }

  attemptsByIp.delete(ip);
  try {
    createSession();
  } catch {
    return NextResponse.json(
      { error: "Admin session is not configured" },
      { status: 500 },
    );
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  destroySession();
  return NextResponse.json({ ok: true });
}
