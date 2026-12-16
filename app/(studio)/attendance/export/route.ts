import { NextResponse } from "next/server";
import { loadAttendance } from "@/lib/attendance";
import { shiftHours } from "@/lib/crew-pay";
import { datedName, nameHeader } from "@/lib/file-name";
import { toCsv } from "@/lib/format";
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
    let rows = await supabase
      .from("attendance_for_user")
      .select("work_date, status, regular_hours, overtime_hours, final_wage, worker_id, remarks, time_in, time_out, headcount, wage_scope")
      .eq("project_id", project)
      .gte("work_date", from)
      .lte("work_date", to)
      .order("work_date");
    if (rows.error && /headcount|wage_scope/i.test(rows.error.message)) {
      const plain = await supabase
        .from("attendance_for_user")
        .select("work_date, status, regular_hours, overtime_hours, final_wage, worker_id, remarks, time_in, time_out")
        .eq("project_id", project)
        .gte("work_date", from)
        .lte("work_date", to)
        .order("work_date");
      if (plain.error) return NextResponse.json({ error: plain.error.message }, { status: 400 });
      rows = { ...plain, data: (plain.data ?? []).map((row) => ({ ...row, headcount: 1, wage_scope: "each" })) };
    }
    if (rows.error) return NextResponse.json({ error: rows.error.message }, { status: 400 });
    const workers = await supabase.from("workers").select("id, full_name, trade, code");
    const names = new Map((workers.data ?? []).map((worker) => [worker.id, worker]));
    const showWages = (rows.data ?? []).some((row) => row.final_wage !== null);
    const header = ["Date", "Worker", "Code", "Trade", "Quantity", "In", "Out", "Hours", "Wage applies", "Remarks"];
    if (showWages) header.push("Wage");
    const body = (rows.data ?? []).map((row) => {
      const worker = names.get(row.worker_id);
      const hours = Number(row.regular_hours ?? 0) + Number(row.overtime_hours ?? 0);
      const line = [
        row.work_date,
        worker?.full_name ?? "",
        worker?.code ?? "",
        worker?.trade ?? "",
        row.headcount ?? 1,
        row.time_in ?? "",
        row.time_out ?? "",
        hours,
        row.wage_scope === "all" ? "For all" : "For one",
        row.remarks ?? "",
      ];
      if (showWages) line.push(row.final_wage ?? "");
      return line;
    });
    const site = await supabase.from("projects").select("name").eq("id", project).maybeSingle();
    // A whole month is named "2026-12", which sorts just before its own days.
    const when = from.slice(0, 7) === to.slice(0, 7) ? from.slice(0, 7) : `${from} to ${to}`;
    return new NextResponse(toCsv([header, ...body]), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": nameHeader(datedName(when, `Attendance ${site.data?.name ?? ""}`, ".csv")),
      },
    });
  }

  const data = await loadAttendance({ date, project: project ?? undefined });
  if (data.error) return NextResponse.json({ error: data.error }, { status: 400 });
  const header = ["Date", "Project", "Worker", "Code", "Trade", "Quantity", "In", "Out", "Hours", "Wage applies", "Remarks"];
  if (data.canSeeWages) header.push("Wage");
  const projectName = data.projects.find((item) => item.id === data.projectId)?.name ?? "";
  const body = data.workers.map((worker) => {
    const hours = shiftHours(worker.timeIn, worker.timeOut);
    const line = [
      data.date,
      projectName,
      worker.name,
      worker.code,
      worker.trade ?? "",
      worker.quantity,
      worker.timeIn ?? "",
      worker.timeOut ?? "",
      hours === null ? "" : Math.round(hours * 100) / 100,
      worker.wageScope === "all" ? "For all" : "For one",
      worker.remarks ?? "",
    ];
    if (data.canSeeWages) line.push(worker.wage ?? "");
    return line;
  });
  return new NextResponse(toCsv([header, ...body]), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": nameHeader(datedName(data.date, `Attendance ${projectName}`, ".csv")),
    },
  });
}
