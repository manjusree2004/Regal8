"use client";

import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseEnv } from "@/lib/supabase/env";

export function createBrowserSupabase() {
  const env = getSupabaseEnv();
  if (!env) return null;
  const secure = typeof window !== "undefined" && window.location.protocol === "https:";
  return createBrowserClient(env.url, env.anonKey, {
    cookieOptions: { path: "/", sameSite: "lax", secure },
  });
}
