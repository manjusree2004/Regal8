import { NextResponse } from "next/server";
import { loadAttendance } from "@/lib/attendance";
import { monthBounds, toCsv } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await loadStudioSession();
  if (!session.signedIn) return NextResponse.json({ error: "Sign in is required." }, { status: 401 });
  const url = new URL(request.url);
  const date = url.searchParams.get("date") ?? undefined;
  const project = url.searchParams.get("project") ?? undefined;
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");

  if (from && to && project) {
    const supabase = await createClient();
    if (!supabase) return NextResponse.json({ error: "Supabase is not connected." }, { status: 503 });
    const rows = await supabase
      .from("attendance_for_user")
      .select("work_date, status, regular_hours, overtime_hours, final_wage, worker_id, remarks")
      .eq("project_id", project)
      .gte("work_date", from)
      .lte("work_date", to)
      .order("work_date");
    if (rows.error) return NextResponse.json({ error: rows.error.message }, { status: 400 });
    const workers = await supabase.from("workers").select("id, full_name, trade, code");
    const names = new Map((workers.data ?? []).map((worker) => [worker.id, worker]));
    const showWages = (rows.data ?? []).some((row) => row.final_wage !== null);
    const header = ["Date", "Worker", "Code", "Trade", "Status", "Regular hours", "Overtime hours", "Remarks"];
    if (showWages) header.push("Wage");
    const body = (rows.data ?? []).map((row) => {
      const worker = names.get(row.worker_id);
      const line = [
        row.work_date,
        worker?.full_name ?? "",
        worker?.code ?? "",
        worker?.trade ?? "",
        row.status,
        row.regular_hours,
        row.overtime_hours,
        row.remarks ?? "",
      ];
      if (showWages) line.push(row.final_wage ?? "");
      return line;
    });
    const label = monthBounds(from).label;
    return new NextResponse(toCsv([header, ...body]), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="attendance-${label.replaceAll(" ", "-").toLowerCase()}.csv"`,
      },
    });
  }

  const data = await loadAttendance({ date, project: project ?? undefined });
  if (data.error) return NextResponse.json({ error: data.error }, { status: 400 });
  const header = ["Date", "Project", "Worker", "Code", "Trade", "Status", "Check in", "Check out", "Regular hours", "Overtime hours", "Remarks", "Supervisor note"];
  if (data.canSeeWages) header.push("Wage");
  const projectName = data.projects.find((item) => item.id === data.projectId)?.name ?? "";
  const body = data.workers.map((worker) => {
    const line = [
      data.date,
      projectName,
      worker.name,
      worker.code,
      worker.trade ?? "",
      worker.status ?? "not marked",
      worker.timeIn ?? "",
      worker.timeOut ?? "",
      worker.regularHours ?? "",
      worker.overtimeHours ?? "",
      worker.remarks ?? "",
      worker.supervisorNote ?? "",
    ];
    if (data.canSeeWages) line.push(worker.wage ?? "");
    return line;
  });
  return new NextResponse(toCsv([header, ...body]), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="attendance-${data.date}.csv"`,
    },
  });
}
