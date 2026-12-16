import { renderToBuffer } from "@react-pdf/renderer";
import { NextResponse } from "next/server";
import { MonthSheetDocument } from "@/components/month-sheet-document";
import { datedName, nameHeader } from "@/lib/file-name";
import { toCsv } from "@/lib/format";
import { lineHours, lineOvertime, peopleOf } from "@/lib/month-sheet";
import { loadMonthSheet } from "@/lib/month-sheet-data";
import { attendanceLabel } from "@/lib/worker-rules";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const data = await loadMonthSheet(params);
  if (data.error) return NextResponse.json({ error: data.error }, { status: 403 });
  if (params.worker && !data.worker) return NextResponse.json({ error: "This worker has no attendance in that month." }, { status: 404 });
  const title = `Worker sheet ${data.worker ? data.worker.name : data.projectName}`;
  if (params.type === "pdf") {
    const buffer = await renderToBuffer(<MonthSheetDocument data={data} />);
    return new NextResponse(new Uint8Array(buffer), { headers: { "Content-Type": "application/pdf", "Content-Disposition": nameHeader(datedName(data.month, title, ".pdf")) } });
  }
  const { worker, showWages } = data;
  const wage = `Wage ${data.currency}`;
  const rows: unknown[][] = worker
    ? [
        ["Date", "Project", "Status", "People", "In", "Out", "Hours", "Overtime", ...(showWages ? [wage] : [])],
        ...worker.lines.map((line) => [line.work_date, line.project, attendanceLabel(line.status), peopleOf(line), line.time_in?.slice(0, 5) ?? "", line.time_out?.slice(0, 5) ?? "", lineHours(line), lineOvertime(line), ...(showWages ? [line.final_wage ?? ""] : [])]),
        ["Total", "", `${worker.totals.days} days`, "", "", "", worker.totals.hours, worker.totals.overtime, ...(showWages ? [worker.totals.wage ?? ""] : [])],
      ]
    : [
        ["Month", "Worker", "Worker ID", "Trade", "Days", "Absent", "Leave", "Hours", "Overtime", "No check-out", ...(showWages ? [wage] : [])],
        ...data.workers.map((row) => [data.month, row.name, row.code, row.trade, row.totals.days, row.totals.absent, row.totals.leave, row.totals.hours, row.totals.overtime, row.totals.open, ...(showWages ? [row.totals.wage ?? ""] : [])]),
      ];
  return new NextResponse(toCsv(rows), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": nameHeader(datedName(data.month, title, ".csv")) } });
}
