import { fetchAll } from "@/lib/fetch-all";
import type { createClient } from "@/lib/supabase/server";

type Client = NonNullable<Awaited<ReturnType<typeof createClient>>>;

export function rpcMissing(error: { code?: string; message: string } | null) {
  if (!error) return false;
  return error.code === "PGRST202" || error.code === "42883" || /could not find the function|does not exist|schema cache/i.test(error.message);
}

export type TaskProjectSummary = {
  projectId: string;
  total: number;
  avgPercent: number;
  openLate: boolean;
  nextTitle: string | null;
};

export type TaskNotice = { id: string; title: string; kind: "overdue" | "upcoming" };

export type TaskSummary = {
  error: string | null;
  total: number;
  completed: number;
  pending: number;
  inProgress: number;
  delayed: number;
  projects: TaskProjectSummary[];
  notice: TaskNotice | null;
};

type TaskRpc = {
  total: number;
  completed: number;
  pending: number;
  in_progress: number;
  delayed: number;
  projects: { project_id: string; total: number; avg_percent: number; open_late: boolean; next_title: string | null }[];
  overdue: { id: string; title: string } | null;
  upcoming: { id: string; title: string } | null;
};

const blankTasks = (error: string | null): TaskSummary => ({
  error,
  total: 0,
  completed: 0,
  pending: 0,
  inProgress: 0,
  delayed: 0,
  projects: [],
  notice: null,
});

// One database call when migration 0023 is applied. Otherwise four counts and the
// single notice row. Neither path downloads every task.
export async function loadStudioTaskSummary(supabase: Client, today: string): Promise<TaskSummary> {
  const { data, error } = await supabase.rpc("studio_task_summary", { p_today: today });
  if (!error && data) {
    const shape = data as TaskRpc;
    const notice = shape.overdue
      ? { id: shape.overdue.id, title: shape.overdue.title, kind: "overdue" as const }
      : shape.upcoming
        ? { id: shape.upcoming.id, title: shape.upcoming.title, kind: "upcoming" as const }
        : null;
    return {
      error: null,
      total: Number(shape.total ?? 0),
      completed: Number(shape.completed ?? 0),
      pending: Number(shape.pending ?? 0),
      inProgress: Number(shape.in_progress ?? 0),
      delayed: Number(shape.delayed ?? 0),
      projects: (shape.projects ?? []).map((row) => ({
        projectId: row.project_id,
        total: Number(row.total ?? 0),
        avgPercent: Number(row.avg_percent ?? 0),
        openLate: Boolean(row.open_late),
        nextTitle: row.next_title,
      })),
      notice,
    };
  }
  if (error && !rpcMissing(error)) return blankTasks(error.message);

  const statuses = ["pending", "in_progress", "completed", "delayed"] as const;
  const [counts, overdue, upcoming] = await Promise.all([
    Promise.all(statuses.map((status) => supabase.from("tasks").select("id", { count: "exact", head: true }).eq("status", status))),
    supabase.from("tasks").select("id, title").neq("status", "completed").not("deadline", "is", null).lt("deadline", today).order("id").limit(1),
    supabase.from("tasks").select("id, title").neq("status", "completed").not("deadline", "is", null).gt("deadline", today).order("deadline").order("id").limit(1),
  ]);
  const countError = counts.find((result) => result.error)?.error ?? overdue.error ?? upcoming.error;
  if (countError) return blankTasks(countError.message);
  const byStatus = Object.fromEntries(statuses.map((status, index) => [status, counts[index].count ?? 0])) as Record<(typeof statuses)[number], number>;
  const total = statuses.reduce((sum, status) => sum + byStatus[status], 0);
  const overdueRow = overdue.data?.[0];
  const upcomingRow = upcoming.data?.[0];
  return {
    error: null,
    total,
    completed: byStatus.completed,
    pending: byStatus.pending,
    inProgress: byStatus.in_progress,
    delayed: byStatus.delayed,
    projects: [],
    notice: overdueRow
      ? { id: overdueRow.id, title: overdueRow.title, kind: "overdue" }
      : upcomingRow
        ? { id: upcomingRow.id, title: upcomingRow.title, kind: "upcoming" }
        : null,
  };
}

export type StockSummary = {
  error: string | null;
  items: number;
  categories: number;
  lowStock: number;
  value: number;
};

// Category count, item count, low stock, and stock value. Falls back to reading the
// stock view only when the summary function is not on the database yet.
export async function loadMaterialStockSummary(supabase: Client): Promise<StockSummary> {
  const { data, error } = await supabase.rpc("material_stock_summary");
  if (!error && data) {
    const shape = data as { items: number; categories: number; low_stock: number; value: number };
    return {
      error: null,
      items: Number(shape.items ?? 0),
      categories: Number(shape.categories ?? 0),
      lowStock: Number(shape.low_stock ?? 0),
      value: Number(shape.value ?? 0),
    };
  }
  if (error && !rpcMissing(error)) return { error: error.message, items: 0, categories: 0, lowStock: 0, value: 0 };

  const stock = await supabase.from("material_stock").select("category, available_qty, minimum_qty, unit_cost, active");
  if (stock.error) return { error: stock.error.message, items: 0, categories: 0, lowStock: 0, value: 0 };
  const items = stock.data ?? [];
  const categories = new Set(items.map((item) => item.category).filter(Boolean));
  return {
    error: null,
    items: items.length,
    categories: categories.size,
    lowStock: items.filter((item) => item.active !== false && Number(item.available_qty) <= Number(item.minimum_qty)).length,
    value: items.reduce((sum, item) => sum + Number(item.available_qty ?? 0) * Number(item.unit_cost ?? 0), 0),
  };
}

export type StatusCount = { project_id: string; status: string; n: number };

export async function loadTaskStatusCounts(supabase: Client, projectId: string): Promise<{ rows: StatusCount[]; error: string | null }> {
  const { data, error } = await supabase.rpc("task_status_counts", { p_project: projectId || null });
  if (!error && data) return { rows: data as StatusCount[], error: null };
  if (error && !rpcMissing(error)) return { rows: [], error: error.message };
  const listed = await fetchAll(() => {
    const query = supabase.from("tasks").select("status, project_id", { count: "exact" }).order("id");
    return projectId ? query.eq("project_id", projectId) : query;
  });
  if (listed.error) return { rows: [], error: listed.error.message };
  return { rows: collapse(listed.data ?? []), error: null };
}

export async function loadSnagStatusCounts(supabase: Client, projectId: string): Promise<{ rows: StatusCount[]; error: string | null }> {
  const { data, error } = await supabase.rpc("snag_status_counts", { p_project: projectId || null });
  if (!error && data) return { rows: data as StatusCount[], error: null };
  if (error && !rpcMissing(error)) return { rows: [], error: error.message };
  const listed = await fetchAll(() => {
    const query = supabase.from("snags").select("status, project_id", { count: "exact" }).order("id");
    return projectId ? query.eq("project_id", projectId) : query;
  });
  if (listed.error) return { rows: [], error: listed.error.message };
  return { rows: collapse(listed.data ?? []), error: null };
}

function collapse(rows: { status: string; project_id: string }[]): StatusCount[] {
  const totals = new Map<string, StatusCount>();
  for (const row of rows) {
    const key = `${row.project_id}|${row.status}`;
    const current = totals.get(key) ?? { project_id: row.project_id, status: row.status, n: 0 };
    current.n += 1;
    totals.set(key, current);
  }
  return [...totals.values()];
}

export type IssueReturn = { project_id: string; material_item_id: string; issued: number; returned: number };

export async function loadIssueReturnSums(supabase: Client, projectId: string): Promise<{ rows: IssueReturn[]; error: string | null }> {
  const { data, error } = await supabase.rpc("material_issue_return_sums", { p_project: projectId || null });
  if (!error && data) {
    return {
      rows: (data as { project_id: string; material_item_id: string; issued: number; returned: number }[]).map((row) => ({
        project_id: row.project_id,
        material_item_id: row.material_item_id,
        issued: Number(row.issued ?? 0),
        returned: Number(row.returned ?? 0),
      })),
      error: null,
    };
  }
  if (error && !rpcMissing(error)) return { rows: [], error: error.message };
  let query = supabase.from("material_transactions").select("project_id, material_item_id, kind, quantity").not("project_id", "is", null).in("kind", ["issue", "return"]);
  if (projectId) query = query.eq("project_id", projectId);
  const listed = await query;
  if (listed.error) return { rows: [], error: listed.error.message };
  const totals = new Map<string, IssueReturn>();
  for (const row of listed.data ?? []) {
    if (!row.project_id) continue;
    const key = `${row.project_id}:${row.material_item_id}`;
    const current = totals.get(key) ?? { project_id: row.project_id, material_item_id: row.material_item_id, issued: 0, returned: 0 };
    if (row.kind === "issue") current.issued += Number(row.quantity);
    if (row.kind === "return") current.returned += Number(row.quantity);
    totals.set(key, current);
  }
  return { rows: [...totals.values()], error: null };
}

export type ItemMovement = { material_item_id: string; kind: string; quantity: number };

export async function loadItemMovementSums(supabase: Client): Promise<{ rows: ItemMovement[]; error: string | null }> {
  const { data, error } = await supabase.rpc("material_item_movement_sums");
  if (!error && data) {
    return {
      rows: (data as ItemMovement[]).map((row) => ({ ...row, quantity: Number(row.quantity ?? 0) })),
      error: null,
    };
  }
  if (error && !rpcMissing(error)) return { rows: [], error: error.message };
  const listed = await supabase.from("material_transactions").select("material_item_id, kind, quantity");
  if (listed.error) return { rows: [], error: listed.error.message };
  const totals = new Map<string, ItemMovement>();
  for (const row of listed.data ?? []) {
    const key = `${row.material_item_id}|${row.kind}`;
    const current = totals.get(key) ?? { material_item_id: row.material_item_id, kind: row.kind, quantity: 0 };
    current.quantity += Number(row.quantity);
    totals.set(key, current);
  }
  return { rows: [...totals.values()], error: null };
}
