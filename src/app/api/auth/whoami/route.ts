// src/app/api/auth/whoami/route.ts
import { NextResponse } from "next/server";
import { cookies } from "next/headers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function base64Decode(input: string): string {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(normalized, "base64").toString("utf8");
}

export async function GET() {
  const cookieStore = await cookies();
  const allCookies = cookieStore.getAll();
  const names = allCookies.map((c) => c.name);

  const authCookieNames = names.filter(
    (n) => n.startsWith("sb-") && n.includes("auth-token"),
  );

  if (authCookieNames.length === 0) {
    return NextResponse.json(
      { error: "no_supabase_auth_cookie", allCookieNames: names },
      { status: 401 },
    );
  }

  const baseName =
    authCookieNames
      .filter((n) => !n.match(/\.\d+$/))
      .sort((a, b) => b.length - a.length)[0] ||
    authCookieNames[0].replace(/\.\d+$/, "");

  const isChunked = authCookieNames.some((n) => n.startsWith(baseName + "."));

  let raw: string;
  if (isChunked) {
    const chunks = authCookieNames
      .filter((n) => n.startsWith(baseName + "."))
      .sort((a, b) => {
        const aNum = parseInt(a.split(".").pop() || "0", 10);
        const bNum = parseInt(b.split(".").pop() || "0", 10);
        return aNum - bNum;
      })
      .map((n) => cookieStore.get(n)?.value ?? "");
    raw = chunks.join("");
  } else {
    raw = cookieStore.get(baseName)?.value ?? "";
  }

  if (!raw) {
    return NextResponse.json(
      { error: "empty_cookie_value", cookieName: baseName },
      { status: 401 },
    );
  }

  // THE FIX: strip the "base64-" prefix that Supabase adds
  let cleaned = raw;
  if (cleaned.startsWith("base64-")) {
    cleaned = cleaned.slice("base64-".length);
  }

  // Try to decode as base64-encoded JSON
  try {
    const decoded = base64Decode(cleaned);
    const session = JSON.parse(decoded);

    if (session?.access_token) {
      return NextResponse.json({
        success: true,
        source: "base64",
        cookieName: baseName,
        wasChunked: isChunked,
        user_id: session.user?.id,
        email: session.user?.email,
        access_token: session.access_token,
        expires_at: session.expires_at,
      });
    }

    if (Array.isArray(session) && session[0]?.access_token) {
      return NextResponse.json({
        success: true,
        source: "base64-array",
        cookieName: baseName,
        user_id: session[0].user?.id,
        email: session[0].user?.email,
        access_token: session[0].access_token,
        expires_at: session[0].expires_at,
      });
    }

    return NextResponse.json(
      {
        error: "session_missing_access_token",
        decodedKeys: Object.keys(session),
        decodedPreview: decoded.substring(0, 300),
      },
      { status: 401 },
    );
  } catch {
    // Fall back to plain JSON
    try {
      const session = JSON.parse(cleaned);
      if (session?.access_token) {
        return NextResponse.json({
          success: true,
          source: "plain_json",
          cookieName: baseName,
          user_id: session.user?.id,
          email: session.user?.email,
          access_token: session.access_token,
          expires_at: session.expires_at,
        });
      }
    } catch {
      // Neither worked
    }

    return NextResponse.json(
      {
        error: "decode_failed",
        cookieName: baseName,
        rawLength: cleaned.length,
        rawPreview: cleaned.substring(0, 100),
        hint: "Prefix stripped. Base64 decode and JSON.parse both failed.",
      },
      { status: 500 },
    );
  }
}