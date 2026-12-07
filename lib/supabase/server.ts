import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { getSupabaseEnv } from "@/lib/supabase/env";

export const createClient = cache(async function createClient() {
  const env = getSupabaseEnv();
  if (!env) return null;

  const cookieStore = await cookies();
  const headerList = await headers();
  const secure = headerList.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https";

  return createServerClient(env.url, env.anonKey, {
    cookieOptions: { path: "/", sameSite: "lax", secure },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Components cannot always write cookies. The proxy refreshes the session.
        }
      },
    },
  });
});
