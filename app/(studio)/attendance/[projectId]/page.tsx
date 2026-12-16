import { FileButton } from "@/components/file-button";
import Link from "@/components/intent-link";
import { AttendanceSheet } from "@/components/attendance-sheet";
import { loadAttendance } from "@/lib/attendance";
import { attendanceLabel } from "@/lib/worker-rules";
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
  const awayRows = data.workers.filter((worker) => ["absent", "leave", "sick_leave"].includes(worker.status ?? ""));
  const onSiteRows = data.workers.filter((worker) => !awayRows.includes(worker));
  const dayHref = (date: string) => `/attendance/${projectId}?date=${date}`;

  return (
    <section className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <Link href={`/attendance?date=${data.date}`} className="text-sm text-[#6f6b64] underline-offset-4 hover:underline">All projects</Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.03em] md:text-[32px]">{project ? project.name : "Attendance"}</h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-[#6f6b64]">
            {project ? `${project.code} · ` : ""}{longDate(data.date)}. A worker joins this list after a face check or an approved manual request.
          </p>
        </div>
        {data.session.signedIn && data.projectId && !data.error ? (
          <div className="flex gap-2">
            {data.canMark ? (
              <Link className="inline-flex h-11 flex-1 items-center justify-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white sm:flex-none" href={`/attendance/${data.projectId}/face`}>
                Daily attendance
              </Link>
            ) : null}
            {data.canMark ? (
              <Link className="inline-flex h-11 flex-1 items-center justify-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm sm:flex-none" href={`/attendance/${data.projectId}/face?tab=enrol`}>
                Workers
              </Link>
            ) : null}
            <FileButton className="inline-flex h-11 flex-1 items-center justify-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm sm:flex-none" href={`/attendance/export?date=${data.date}&project=${data.projectId}`}>
              Export day
            </FileButton>
          </div>
        ) : null}
      </div>

      {data.error ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">{data.error}</p> : null}

      <form action={`/attendance/${projectId}`} className="flex flex-col gap-2 rounded-[22px] border border-[#e6e1d8] bg-white p-2 lg:flex-row lg:items-center">
        <div className="grid grid-cols-2 gap-2 lg:flex">
          <Link href={dayHref(previous)} aria-label="Previous day" className="grid h-11 place-items-center rounded-2xl border border-[#e6e1d8] text-lg lg:w-11">‹</Link>
          <Link href={dayHref(next)} aria-label="Next day" className="grid h-11 place-items-center rounded-2xl border border-[#e6e1d8] text-lg lg:w-11">›</Link>
        </div>
        <label className="min-w-0 text-sm text-[#6f6b64] lg:flex-1">
          <span className="sr-only">Date</span>
          <input type="date" name="date" defaultValue={data.date} className="h-11 w-full min-w-0 rounded-2xl border border-[#e6e1d8] px-3 text-[#1c1c1a]" />
        </label>
        <button className="h-11 w-full shrink-0 rounded-full bg-[#1c1c1a] px-5 text-sm text-white lg:w-auto">Show</button>
      </form>

      {data.session.signedIn && data.projectId && !data.error ? (
        <AttendanceSheet
          key={`${data.projectId}:${data.date}:${data.workers.map((worker) => `${worker.id}:${worker.quantity}:${worker.timeIn}:${worker.timeOut}:${worker.wage}:${worker.wageScope}`).join(",")}`}
          projectId={data.projectId}
          workDate={data.date}
          workers={onSiteRows}
          canMark={data.canMark}
          canSeeWages={data.canSeeWages}
          currency={data.currency}
          locked={locked}
          reportId={data.report?.id ?? null}
          standardHours={data.standardHours}
          otMultiplier={data.otMultiplier}
        />
      ) : null}

      {awayRows.length > 0 ? (
        <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
          <h2 className="text-lg font-semibold">Away</h2>
          <ul className="mt-2 divide-y divide-[#f0ece6] text-sm">
            {awayRows.map((worker) => <li key={worker.id} className="flex justify-between gap-3 py-2"><span className="min-w-0 break-words">{worker.name}</span><span className="shrink-0 text-[#6f6b64]">{attendanceLabel(worker.status ?? "")}</span></li>)}
          </ul>
        </article>
      ) : null}

      {data.session.signedIn && data.projectId && !data.error ? (
        <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
          <h2 className="text-lg font-semibold">{data.month.label || "This month"}</h2>
          {data.month.rows === 0 ? (
            <p className="mt-2 text-sm text-[#8a857c]">No attendance has been saved for this project in this month.</p>
          ) : (
            <p className="mt-2 text-sm leading-6 text-[#6f6b64]">
              {data.month.rows} {data.month.rows === 1 ? "line" : "lines"} · {data.month.headcount} on site
              {data.month.wage !== null ? ` · wages ${money(data.month.wage, data.currency)}` : ""}
            </p>
          )}
          <Link className="mr-4 mt-3 inline-block text-sm underline-offset-4 hover:underline" href={`/attendance/history?project=${data.projectId}`}>History</Link>
          <FileButton className="mt-3 inline-block text-sm underline-offset-4 hover:underline" href={`/attendance/export?project=${data.projectId}&from=${bounds.start}&to=${bounds.end}`}>
            Export month
          </FileButton>
        </article>
      ) : null}
    </section>
  );
}
