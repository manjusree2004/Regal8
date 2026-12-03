import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") ?? "/auth/accept";
  // Only a path on this site. Browsers read "/\evil.com" like "//evil.com" (another site), so
  // both are refused, and the result is checked to still be on this origin.
  const local = next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\");
  const target = new URL(local ? next : "/auth/accept", url.origin);
  const safeNext = target.origin === url.origin ? target.pathname + target.search : "/auth/accept";
  if (code) {
    const supabase = await createClient();
    if (supabase) await supabase.auth.exchangeCodeForSession(code);
  }
  return NextResponse.redirect(new URL(safeNext, url.origin));
}
