import { fetchAll } from "@/lib/fetch-all";
import { monthBounds, todayIso } from "@/lib/format";
import { byWorker, monthTotals, readMonth, type MonthLine, type MonthTotals } from "@/lib/month-sheet";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export type WorkerMonth = { id: string; name: string; code: string; trade: string; totals: MonthTotals; lines: (MonthLine & { project: string })[] };
export type MonthSheet = {
  error: string | null; month: string; label: string; currency: string; showWages: boolean;
  projectId: string; projectName: string; projects: { id: string; name: string }[]; workers: WorkerMonth[]; worker: WorkerMonth | null;
};

// Wages come from attendance_for_user, where the database itself empties them for an account that
// may not see them.
export async function loadMonthSheet(raw: { month?: string; project?: string; worker?: string }): Promise<MonthSheet> {
  const month = readMonth(raw.month, todayIso());
  const bounds = monthBounds(`${month}-01`);
  const empty: MonthSheet = { error: null, month, label: bounds.label, currency: "AED", showWages: false, projectId: "", projectName: "", projects: [], workers: [], worker: null };
  const session = await loadStudioSession();
  if (!session.signedIn) return { ...empty, error: "Sign in to open worker sheets." };
  if (session.role !== "admin" && session.role !== "supervisor") return { ...empty, error: "Worker sheets open for an Owner / Admin or a supervisor." };
  const supabase = await createClient();
  if (!supabase) return { ...empty, error: "Supabase is not connected." };
  const isId = (value?: string) => Boolean(value && /^[0-9a-f-]{36}$/i.test(value));

  const [projects, workers, settings, lines] = await Promise.all([
    supabase.from("projects").select("id, name").order("name"),
    fetchAll(() => supabase.from("workers").select("id, full_name, code, trade", { count: "exact" }).order("id")),
    supabase.from("company_settings").select("currency").eq("id", 1).maybeSingle(),
    fetchAll(() => {
      const query = supabase
        .from("attendance_for_user")
        .select("id, worker_id, project_id, work_date, status, remarks, time_in, time_out, regular_hours, overtime_hours, final_wage, headcount", { count: "exact" })
        .gte("work_date", bounds.start)
        .lte("work_date", bounds.end);
      return (isId(raw.project) ? query.eq("project_id", raw.project!) : query).order("work_date").order("id");
    }),
  ]);
  const error = projects.error ?? workers.error ?? lines.error;
  if (error) return { ...empty, error: error.message };
  const projectRows = projects.data ?? [];
  const projectName = new Map(projectRows.map((row) => [row.id, row.name]));
  const known = new Map((workers.data ?? []).map((row) => [row.id, row]));
  const sheets = [...byWorker((lines.data ?? []) as MonthLine[])].map(([id, rows]) => ({
    id,
    name: known.get(id)?.full_name ?? "Worker",
    code: known.get(id)?.code ?? "",
    trade: known.get(id)?.trade ?? "",
    totals: monthTotals(rows),
    lines: rows.map((row) => ({ ...row, project: projectName.get(row.project_id) ?? "" })),
  })).sort((a, b) => a.name.localeCompare(b.name) || a.code.localeCompare(b.code));
  return {
    ...empty,
    currency: settings.data?.currency ?? "AED",
    showWages: sheets.some((row) => row.totals.wage !== null),
    projectId: isId(raw.project) && projectName.has(raw.project!) ? raw.project! : "",
    projectName: projectName.get(raw.project ?? "") ?? "",
    projects: projectRows,
    workers: sheets,
    worker: sheets.find((row) => row.id === raw.worker) ?? null,
  };
}
