import { NextResponse } from "next/server";
import { loadHistory, readHistoryFilters, type HistoryRow } from "@/lib/attendance-history";
import { uaeClock } from "@/lib/face-rules";
import { datedName, nameHeader } from "@/lib/file-name";
import { todayIso, toCsv } from "@/lib/format";
import { loadStudioSession } from "@/lib/studio";
import { attendanceLabel, verificationLabel } from "@/lib/worker-rules";

export const dynamic = "force-dynamic";

function uaeStamp(at: string | null) {
  if (!at) return "";
  const { date, time } = uaeClock(new Date(at));
  return `${date} ${time}`;
}

export async function GET(request: Request) {
  const session = await loadStudioSession();
  if (!session.signedIn) return NextResponse.json({ error: "Sign in is required." }, { status: 401 });
  const filters = readHistoryFilters(Object.fromEntries(new URL(request.url).searchParams));
  const rows: HistoryRow[] = [];
  for (;;) {
    const part = await loadHistory(filters, 1000, rows.length);
    if (part.error) return NextResponse.json({ error: part.error }, { status: 400 });
    rows.push(...part.rows);
    if (part.rows.length < 1000 || rows.length >= 50_000) break;
  }
  const header = ["Date", "Project", "Worker ID", "Worker", "Status", "In", "Out", "Hours", "Verification", "Verified at (UAE)", "Manual reason"];
  const body = rows.map((row) => [row.work_date, row.project_name, row.worker_code, row.worker_name, attendanceLabel(row.status), row.time_in?.slice(0, 5) ?? "", row.time_out?.slice(0, 5) ?? "", Number(row.hours), verificationLabel(row.verification), uaeStamp(row.verified_at), row.reason ?? ""]);
  return new NextResponse(toCsv([header, ...body]), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": nameHeader(datedName(todayIso(), "Attendance history", ".csv")) } });
}
