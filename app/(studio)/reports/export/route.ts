import { NextResponse } from "next/server";
import { nameHeader } from "@/lib/file-name";
import { toCsv } from "@/lib/format";
import { loadReports, reportFileName } from "@/lib/reports";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const data = await loadReports({
    from: url.searchParams.get("from") ?? undefined,
    to: url.searchParams.get("to") ?? undefined,
    project: url.searchParams.get("project") ?? undefined,
  });
  if (!data.signedIn) return NextResponse.json({ error: "Sign in is required." }, { status: 401 });
  const rows: unknown[][] = [["Section", "Label", "Value"]];
  for (const row of data.daily) rows.push(["Daily report", `${row.date} ${row.project}`, row.status]);
  for (const line of data.briefing) rows.push(["Daily read", "", line]);
  for (const row of data.attendance) rows.push(["Attendance", row.date, `present ${row.present}; absent ${row.absent}; half ${row.halfDay}; sick ${row.sickLeave}; leave ${row.leave}`]);
  for (const row of data.hours) rows.push(["Hours", row.date, row.hours]);
  if (data.labourTotal !== null) {
    for (const row of data.labour) rows.push(["Labour wage", row.date, row.wage]);
  }
  for (const row of data.expenses) rows.push(["Expense", row.category, row.total]);
  for (const row of data.materials) rows.push(["Material use", row.project, row.quantity]);
  for (const row of data.payments) rows.push(["Payment request", row.status, row.count]);
  for (const row of data.projectsCost) rows.push(["Project cost", row.project, row.labour + row.materials + row.other]);
  for (const row of data.equipment) rows.push(["Equipment", row.label, `${row.hours} hours; ${row.cost}`]);
  for (const row of data.progress) rows.push(["Task progress", row.project, `${row.done} completed; ${row.open} open`]);
  for (const row of data.snags) rows.push(["Snag", row.status, row.count]);
  for (const row of data.monthly) rows.push(["Month", row.month, `expenses ${row.cost}; received ${row.received}`]);
  return new NextResponse(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": nameHeader(reportFileName(data, ".csv")),
    },
  });
}
