import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/lib/supabase/env";

export function createAdminClient() {
  const env = getSupabaseEnv();
  // Legacy "service_role" key or the newer "secret" key (sb_secret_...), whichever is set.
  const rawService = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const serviceKey = rawService && !rawService.includes("your-service") ? rawService : process.env.SUPABASE_SECRET_KEY;
  if (!env || !serviceKey || serviceKey.includes("your-service")) return null;

  return createClient(env.url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
