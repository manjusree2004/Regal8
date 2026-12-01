import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";

const roleLabels: Record<string, string> = {
  admin: "Owner / Admin",
  client_rep: "Client Representative",
  supervisor: "Supervisor",
  employee: "Employee",
};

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

function readSession(raw: string) {
  const normalized = decodeURIComponent(raw).replace(/^base64-/, "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  return JSON.parse(padded.startsWith("{") ? padded : atob(padded)) as { expires_at?: number; user?: { id?: string } };
}

async function freshUserId() {
  const cookieStore = await cookies();
  const parts = cookieStore.getAll()
    .filter((cookie) => cookie.name.includes("-auth-token"))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((cookie) => cookie.value);
  if (parts.length === 0) return null;
  try {
    const parsed = readSession(parts.join(""));
    if (typeof parsed.expires_at === "number" && parsed.expires_at * 1000 - Date.now() > 60_000 && parsed.user?.id) {
      return parsed.user.id;
    }
  } catch {
    return null;
  }
  return null;
}

type CachedProfile = { full_name: string | null; role: string; active: boolean };
const profileCache = new Map<string, { at: number; profile: CachedProfile | null }>();

async function profileFor(supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>, userId: string) {
  const hit = profileCache.get(userId);
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.profile;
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

  let userId = await freshUserId();
  if (!userId) {
    const { data } = await supabase.auth.getUser();
    userId = data.user?.id ?? null;
  }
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
    roleLabel: roleLabels[profile.role] ?? "Member",
    initials: initialsFrom(name),
    userId,
  };
});
