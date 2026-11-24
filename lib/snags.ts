import { createClient } from "@/lib/supabase/server";

export const snagCategories = [
  "Civil Work",
  "Electrical",
  "Plumbing",
  "Flooring and Tiles",
  "Painting and Finishing",
  "Carpentry",
  "Interior Work",
  "Fixtures and Fittings",
  "Alteration",
  "Other",
] as const;

export const snagStatuses = [
  "reported",
  "assigned",
  "in_progress",
  "rectification_submitted",
  "under_review",
  "rework_required",
  "resolved",
  "closed",
] as const;

export function snagStatusLabel(status: string) {
  return status.replaceAll("_", " ");
}

export type SnagRow = {
  id: string;
  project_id: string;
  task_id: string | null;
  code: string;
  title: string;
  description: string | null;
  location: string | null;
  category: string | null;
  priority: string;
  status: string;
  reported_on: string;
  reported_by: string | null;
  assignee_id: string | null;
  target_date: string | null;
  remarks: string | null;
};

export async function loadProjectSnags(projectId: string) {
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase is not connected.", snags: [] as SnagRow[], missing: false };
  const result = await supabase
    .from("snags")
    .select("id, project_id, task_id, code, title, description, location, category, priority, status, reported_on, reported_by, assignee_id, target_date, remarks")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });
  const missing = Boolean(result.error?.message.includes("snags") && result.error.message.includes("schema cache"));
  return { error: missing ? null : result.error?.message ?? null, snags: (result.data ?? []) as SnagRow[], missing };
}
