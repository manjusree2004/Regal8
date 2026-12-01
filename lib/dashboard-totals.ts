import { fetchAll } from "@/lib/fetch-all";
import type { createClient } from "@/lib/supabase/server";

type Client = NonNullable<Awaited<ReturnType<typeof createClient>>>;

export type DashboardTotals = {
  error: string | null;
  receiptsByProject: Map<string, number>;
  expensesTotal: number;
  completedByMonth: Map<string, number>;
};

type RpcShape = {
  receipts_by_project: { project_id: string; total: number | string }[];
  expenses_total: number | string;
  completed_by_month: { month: string; count: number | string }[];
};

// Whether public.dashboard_totals() (migration 0015) exists on this database. Checked once and
// re-checked every 10 minutes, so the dashboard never pays for a failed call on every load and
// picks the function up soon after the migration is applied.
let rpcState: { available: boolean; checkedAt: number } | null = null;
const recheckMs = 10 * 60_000;

// Totals for the dashboard: money received per project, total expenses, and completed task
// updates per month since `since` (YYYY-MM-DD). One database round trip that returns only the
// sums when migration 0015 is applied; otherwise the original row-by-row reads (all pages).
// Row-level security applies the same way in both paths.
export async function loadDashboardTotals(supabase: Client, since: string): Promise<DashboardTotals> {
  const tryRpc = !rpcState || rpcState.available || Date.now() - rpcState.checkedAt > recheckMs;
  if (tryRpc) {
    const { data, error } = await supabase.rpc("dashboard_totals", { p_since: since });
    if (!error && data) {
      rpcState = { available: true, checkedAt: Date.now() };
      const shape = data as RpcShape;
      return {
        error: null,
        receiptsByProject: new Map(shape.receipts_by_project.map((row) => [row.project_id, Number(row.total ?? 0)])),
        expensesTotal: Number(shape.expenses_total ?? 0),
        completedByMonth: new Map(shape.completed_by_month.map((row) => [row.month, Number(row.count ?? 0)])),
      };
    }
    // PGRST202 / 42883: the function is not there yet. Anything else is a real error: fall back too.
    rpcState = { available: false, checkedAt: Date.now() };
  }

  const [updates, receipts, expenses] = await Promise.all([
    fetchAll(() => supabase.from("task_updates").select("status, created_at", { count: "exact" }).eq("status", "completed").gte("created_at", since).order("id")),
    fetchAll(() => supabase.from("client_receipts").select("project_id, total", { count: "exact" }).order("id")),
    fetchAll(() => supabase.from("expenses").select("total", { count: "exact" }).order("id")),
  ]);
  const error = updates.error?.message ?? receipts.error?.message ?? expenses.error?.message ?? null;
  const receiptsByProject = new Map<string, number>();
  for (const row of receipts.data ?? []) {
    receiptsByProject.set(row.project_id, (receiptsByProject.get(row.project_id) ?? 0) + Number(row.total ?? 0));
  }
  const completedByMonth = new Map<string, number>();
  for (const row of updates.data ?? []) {
    const key = String(row.created_at).slice(0, 7);
    completedByMonth.set(key, (completedByMonth.get(key) ?? 0) + 1);
  }
  return {
    error,
    receiptsByProject,
    expensesTotal: (expenses.data ?? []).reduce((sum, row) => sum + Number(row.total ?? 0), 0),
    completedByMonth,
  };
}
