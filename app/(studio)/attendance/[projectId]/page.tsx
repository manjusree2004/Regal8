import Link from "next/link";
import { AttendanceSheet } from "@/components/attendance-sheet";
import { loadAttendance } from "@/lib/attendance";
import { longDate, money, monthBounds, shiftDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ProjectAttendancePage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ date?: string }>;
}) {
  const { projectId } = await params;
  const filters = await searchParams;
  const data = await loadAttendance({ date: filters.date, project: projectId, strict: true });
  const previous = shiftDate(data.date, -1);
  const next = shiftDate(data.date, 1);
  const project = data.projects.find((item) => item.id === data.projectId);
  const locked = Boolean(data.report && !["draft", "returned"].includes(data.report.status));
  const bounds = monthBounds(data.date);
  const dayHref = (date: string) => `/attendance/${projectId}?date=${date}`;

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href={`/attendance?date=${data.date}`} className="text-sm text-[#6f6b64] underline-offset-4 hover:underline">All projects</Link>
          <h1 className="mt-2 text-[32px] font-semibold tracking-[-0.03em]">{project ? project.name : "Attendance"}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6f6b64]">
            {project ? `${project.code} · ` : ""}{longDate(data.date)}. Type a name, then mark present, absent, half day, sick leave, or leave. Hours and the wage rate sit on the same row.
          </p>
        </div>
        {data.session.signedIn && data.projectId && !data.error ? (
          <a className="rounded-full border border-[#e6e1d8] bg-white px-4 py-2 text-sm" href={`/attendance/export?date=${data.date}&project=${data.projectId}`}>
            Export day
          </a>
        ) : null}
      </div>

      {data.error ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">{data.error}</p> : null}

      <form action={`/attendance/${projectId}`} className="flex flex-wrap items-end gap-3 rounded-[22px] border border-[#e6e1d8] bg-white p-3">
        <div className="flex items-center gap-2">
          <Link href={dayHref(previous)} className="grid h-12 w-12 place-items-center rounded-2xl border border-[#e6e1d8] text-lg">‹</Link>
          <Link href={dayHref(next)} className="grid h-12 w-12 place-items-center rounded-2xl border border-[#e6e1d8] text-lg">›</Link>
        </div>
        <label className="text-sm text-[#6f6b64]">
          Date
          <input type="date" name="date" defaultValue={data.date} className="mt-1 h-12 rounded-2xl border border-[#e6e1d8] px-3 text-[#1c1c1a]" />
        </label>
        <button className="h-12 rounded-full bg-[#1c1c1a] px-5 text-sm text-white">Show</button>
      </form>

      {data.session.signedIn && data.projectId && !data.error ? (
        <AttendanceSheet
          key={`${data.projectId}:${data.date}:${data.workers.map((worker) => `${worker.id}:${worker.status}:${worker.regularHours}:${worker.wage}`).join(",")}`}
          projectId={data.projectId}
          workDate={data.date}
          workers={data.workers}
          canMark={data.canMark}
          canSeeWages={data.canSeeWages}
          currency={data.currency}
          locked={locked}
          reportId={data.report?.id ?? null}
        />
      ) : null}

      {data.session.signedIn && data.projectId && !data.error ? (
        <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
          <h2 className="text-lg font-semibold">{data.month.label || "This month"}</h2>
          {data.month.rows === 0 ? (
            <p className="mt-2 text-sm text-[#8a857c]">No attendance has been saved for this project in this month.</p>
          ) : (
            <p className="mt-2 text-sm leading-6 text-[#6f6b64]">
              {data.month.rows} marks · {data.month.present} present · {data.month.absent} absent · {data.month.halfDay} half day · {data.month.sickLeave} sick leave · {data.month.leave} leave
              {data.month.wage !== null ? ` · wages ${money(data.month.wage, data.currency)}` : ""}
            </p>
          )}
          <a className="mt-3 inline-block text-sm underline-offset-4 hover:underline" href={`/attendance/export?project=${data.projectId}&from=${bounds.start}&to=${bounds.end}`}>
            Export month
          </a>
        </article>
      ) : null}
    </section>
  );
}
