import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

function decodeSession(raw: string) {
  const normalized = decodeURIComponent(raw).replace(/^base64-/, "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  return JSON.parse(padded.startsWith("{") ? padded : atob(padded)) as { expires_at?: number };
}

function sessionStillValid(request: NextRequest) {
  const parts = request.cookies.getAll()
    .filter((cookie) => cookie.name.includes("-auth-token"))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((cookie) => cookie.value);
  if (parts.length === 0) return false;
  try {
    const parsed = decodeSession(parts.join(""));
    return typeof parsed.expires_at === "number" && parsed.expires_at * 1000 - Date.now() > 60_000;
  } catch {
    return false;
  }
}

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (request.headers.get("next-router-prefetch") === "1" || request.headers.get("purpose") === "prefetch") return response;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Either name works: older projects call it the anon key, newer Supabase (and its Vercel
  // integration) call it the publishable key.
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !anonKey || url.includes("YOUR-PROJECT") || anonKey.includes("your-anon")) return response;
  if (sessionStillValid(request)) return response;

  const secure = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https" || request.nextUrl.protocol === "https:";
  const supabase = createServerClient(url, anonKey, {
    cookieOptions: { path: "/", sameSite: "lax", secure },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  await supabase.auth.getUser();
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|face/|favicon.ico|sw.js|manifest.webmanifest|icon|apple-icon|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
