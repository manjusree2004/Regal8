import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";

const roleLabels: Record<string, string> = {
  admin: "Owner / Admin",
  client_rep: "Client Representative",
  supervisor: "Supervisor",
  employee: "Employee",
};

export function roleTitle(role: string | null | undefined) {
  if (!role) return "—";
  return roleLabels[role] ?? role;
}

export type StudioSession = {
  configured: boolean;
  signedIn: boolean;
  name: string | null;
  role: string | null;
  roleLabel: string | null;
  initials: string;
  userId: string | null;
};

function initialsFrom(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "R8";
}

type CachedProfile = { full_name: string | null; role: string; active: boolean };
const profileCache = new Map<string, { at: number; profile: CachedProfile | null }>();

async function profileFor(supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>, userId: string) {
  const hit = profileCache.get(userId);
  if (hit && Date.now() - hit.at < 60_000) return hit.profile;
  const { data } = await supabase.from("profiles").select("full_name, role, active").eq("id", userId).maybeSingle();
  const profile = data ? { full_name: data.full_name, role: data.role, active: data.active !== false } : null;
  profileCache.set(userId, { at: Date.now(), profile });
  return profile;
}

export const loadStudioSession = cache(async function loadStudioSession(): Promise<StudioSession> {
  if (!getSupabaseEnv()) {
    return {
      configured: false,
      signedIn: false,
      name: null,
      role: null,
      roleLabel: null,
      initials: "R8",
      userId: null,
    };
  }

  const supabase = await createClient();
  if (!supabase) {
    return {
      configured: false,
      signedIn: false,
      name: null,
      role: null,
      roleLabel: null,
      initials: "R8",
      userId: null,
    };
  }

  // The user id must come from a verified token. Reading it straight out of the cookie let anyone
  // edit their cookie and be treated as another member (including an admin).
  // getClaims() checks the token signature locally (or asks Supabase for legacy keys).
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = typeof claimsData?.claims?.sub === "string" ? claimsData.claims.sub : null;
  if (!userId) {
    return {
      configured: true,
      signedIn: false,
      name: null,
      role: null,
      roleLabel: null,
      initials: "R8",
      userId: null,
    };
  }

  const profile = await profileFor(supabase, userId);

  if (!profile || profile.active === false) {
    return {
      configured: true,
      signedIn: false,
      name: null,
      role: null,
      roleLabel: null,
      initials: "R8",
      userId: null,
    };
  }

  const name = profile.full_name?.trim() || "Signed in";
  return {
    configured: true,
    signedIn: true,
    name,
    role: profile.role,
    roleLabel: roleTitle(profile.role),
    initials: initialsFrom(name),
    userId,
  };
});
