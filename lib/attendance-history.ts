import { createClient } from "@/lib/supabase/server";
import { attendanceStatuses, verifications } from "@/lib/worker-rules";

export type HistoryFilters = { project?: string; worker?: string; from?: string; to?: string; status?: string; verification?: string };
export type HistoryRow = {
  id: string; project_id: string; project_name: string; worker_id: string; worker_name: string; worker_code: string; work_date: string; status: string;
  time_in: string | null; time_out: string | null; hours: number; verification: string; verified_at: string | null; reason: string | null; total: number;
};

// Filters come from the address bar; anything that is not a known value is dropped.
export function readHistoryFilters(raw: Record<string, string | undefined>): HistoryFilters {
  const id = (value?: string) => (value && /^[0-9a-f-]{36}$/i.test(value) ? value : undefined);
  const day = (value?: string) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : undefined);
  return {
    project: id(raw.project),
    worker: id(raw.worker),
    from: day(raw.from),
    to: day(raw.to),
    status: attendanceStatuses.find((item) => item.value === raw.status)?.value,
    verification: verifications.find((item) => item.value === raw.verification)?.value,
  };
}

export async function loadHistory(filters: HistoryFilters, limit: number, offset: number): Promise<{ rows: HistoryRow[]; total: number; error: string | null }> {
  const supabase = await createClient();
  if (!supabase) return { rows: [], total: 0, error: "Supabase is not connected." };
  const { data, error } = await supabase.rpc("attendance_history", {
    p_project: filters.project ?? null, p_worker: filters.worker ?? null, p_from: filters.from ?? null, p_to: filters.to ?? null,
    p_status: filters.status ?? null, p_verification: filters.verification ?? null, p_limit: limit, p_offset: offset,
  });
  if (error) return { rows: [], total: 0, error: /attendance_history/.test(error.message) ? "Apply database migration 0026_verified_attendance.sql first." : error.message };
  const rows = (data ?? []) as HistoryRow[];
  return { rows, total: Number(rows[0]?.total ?? 0), error: null };
}
