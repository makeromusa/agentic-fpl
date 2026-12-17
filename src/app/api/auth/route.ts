import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { supabase } from "@/lib/supabase";

const SESSION_COOKIE = "agentic_fpl_session";
const USERS_COOKIE = "agentic_fpl_accounts";

function getSecret(): string {
  return process.env.AUTH_SECRET || process.env.GEMINI_API_KEY || "agentic-fpl-session-secret";
}

function signPayload(payload: string): string {
  const sig = crypto.createHmac("sha256", getSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

function verifyPayload(token: string | undefined): any | null {
  if (!token || !token.includes(".")) return null;
  const lastDot = token.lastIndexOf(".");
  const payload = token.slice(0, lastDot);
  const sig = token.slice(lastDot + 1);
  const expected = crypto.createHmac("sha256", getSecret()).update(payload).digest("base64url");
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

function hashPassword(password: string, salt?: string): string {
  const useSalt = salt || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, useSalt, 32).toString("hex");
  return `${useSalt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, hash] = storedHash.split(":");
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(password, salt, 32).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(derived, "hex"));
}

// In-memory account cache for current server instance
const memoryUsers = new Map<string, { displayName: string; passwordHash: string }>();

export async function GET(req: NextRequest) {
  const sessionToken = req.cookies.get(SESSION_COOKIE)?.value;
  const session = verifyPayload(sessionToken);
  if (!session?.displayName) {
    return NextResponse.json({ authenticated: false, user: null });
  }
  return NextResponse.json({
    authenticated: true,
    user: { displayName: session.displayName },
  });
}

export async function DELETE() {
  const res = NextResponse.json({ success: true });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}

export async function POST(req: NextRequest) {
  try {
    const { mode, displayName, password } = await req.json();
    const cleanName = (displayName || "").trim();
    const normalizedKey = cleanName.toLowerCase();

    if (cleanName.length < 2) {
      return NextResponse.json(
        { success: false, error: "Display name must be at least 2 characters." },
        { status: 400 }
      );
    }
    if (!password || password.length < 4) {
      return NextResponse.json(
        { success: false, error: "Password must be at least 4 characters." },
        { status: 400 }
      );
    }

    // Load cookie-persisted accounts map (works across serverless invocations)
    const accountsCookie = verifyPayload(req.cookies.get(USERS_COOKIE)?.value) || {};

    if (mode === "signup") {
      // Check if user already exists in Supabase (best effort) or cookie/memory
      let existingHash: string | null =
        accountsCookie[normalizedKey]?.passwordHash ||
        memoryUsers.get(normalizedKey)?.passwordHash ||
        null;

      if (!existingHash) {
        try {
          const { data } = await supabase
            .from("app_users")
            .select("password_hash")
            .eq("username", normalizedKey)
            .maybeSingle();
          if (data?.password_hash) existingHash = data.password_hash;
        } catch {
          // Ignore if Supabase table isn't created or reachable
        }
      }

      if (existingHash) {
        return NextResponse.json(
          { success: false, error: `Display name "${cleanName}" is already registered. Please sign in.` },
          { status: 409 }
        );
      }

      const passwordHash = hashPassword(password);
      memoryUsers.set(normalizedKey, { displayName: cleanName, passwordHash });
      accountsCookie[normalizedKey] = { displayName: cleanName, passwordHash };

      try {
        await supabase.from("app_users").insert({
          username: normalizedKey,
          display_name: cleanName,
          password_hash: passwordHash,
        });
      } catch {
        // Fallback cookie & memory store handles persistence cleanly
      }

      const sessionToken = signPayload(
        Buffer.from(JSON.stringify({ displayName: cleanName, iat: Date.now() })).toString("base64url")
      );
      const accountsToken = signPayload(
        Buffer.from(JSON.stringify(accountsCookie)).toString("base64url")
      );

      const res = NextResponse.json({
        success: true,
        user: { displayName: cleanName },
      });
      res.cookies.set(SESSION_COOKIE, sessionToken, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
      res.cookies.set(USERS_COOKIE, accountsToken, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
      return res;
    }

    // Sign-in mode
    let account = accountsCookie[normalizedKey] || memoryUsers.get(normalizedKey) || null;

    if (!account) {
      try {
        const { data } = await supabase
          .from("app_users")
          .select("display_name, password_hash")
          .eq("username", normalizedKey)
          .maybeSingle();
        if (data?.password_hash) {
          account = {
            displayName: data.display_name || cleanName,
            passwordHash: data.password_hash,
          };
        }
      } catch {
        // Ignore Supabase lookup failure
      }
    }

    if (!account || !verifyPassword(password, account.passwordHash)) {
      return NextResponse.json(
        { success: false, error: "Invalid display name or password." },
        { status: 401 }
      );
    }

    const sessionToken = signPayload(
      Buffer.from(JSON.stringify({ displayName: account.displayName, iat: Date.now() })).toString("base64url")
    );
    const res = NextResponse.json({
      success: true,
      user: { displayName: account.displayName },
    });
    res.cookies.set(SESSION_COOKIE, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Authentication failed" },
      { status: 500 }
    );
  }
}
