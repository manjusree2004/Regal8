import { createClient } from "@/lib/supabase/server";
import { snagCategories, snagStatusLabel, snagStatuses } from "@/lib/snag-labels";

export { snagCategories, snagStatusLabel, snagStatuses };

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
