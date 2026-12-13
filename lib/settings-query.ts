import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string) {
  return uuidPattern.test(value);
}

export function related<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export function foundationMissing(message: string | null | undefined) {
  if (!message) return false;
  return /schema cache|does not exist|could not find|departments|designations|employee_code|app_settings|permission_definitions|configuration_history|list_studio_roles|list_permission_capabilities|list_setting_data_types/i.test(message);
}

export function searchNeedle(value: string | undefined) {
  return (value ?? "").replace(/[%_,()]/g, "").trim().replace(/\s+/g, "%").slice(0, 80);
}

export function stringList(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

export async function requireSettingsAdmin() {
  const session = await loadStudioSession();
  if (!session.signedIn) {
    return { session, supabase: null, denied: "Sign in to open settings." };
  }
  if (session.role !== "admin") {
    return { session, supabase: null, denied: "Only an admin can open this page." };
  }
  const supabase = await createClient();
  if (!supabase) {
    return { session, supabase: null, denied: "Supabase is not connected." };
  }
  return { session, supabase, denied: null as string | null };
}

export const profileColumns = `
  id, full_name, email, phone, employee_code, active, created_at, role,
  department_id, designation_id, reports_to,
  department:departments!profiles_department_id_fkey(id, name, active),
  designation:designations!profiles_designation_id_fkey(id, name, active),
  manager:profiles!profiles_reports_to_fkey(id, full_name)
`;
