import Link from "@/components/intent-link";
import { redirect } from "next/navigation";
import { loadAttendanceProjects } from "@/lib/attendance";
import { longDate, shiftDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; project?: string }>;
}) {
  const filters = await searchParams;
  if (filters.project) {
    const date = filters.date && /^\d{4}-\d{2}-\d{2}$/.test(filters.date) ? `?date=${filters.date}` : "";
    redirect(`/attendance/${filters.project}${date}`);
  }
  const data = await loadAttendanceProjects(filters.date);
  const previous = shiftDate(data.date, -1);
  const next = shiftDate(data.date, 1);

  return (
    <section className="space-y-3">
      <div>
        <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Attendance</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6f6b64]">
          Open a project to verify and mark its workers for the day.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {data.session.role === "admin" || data.session.role === "supervisor" ? <Link href="/attendance/month" className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm">Worker sheet</Link> : null}
          <Link href="/attendance/history" className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm">Attendance history</Link>
        </div>
      </div>

      {data.error ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">{data.error}</p> : null}

      <form action="/attendance" className="flex flex-col gap-2 rounded-[22px] border border-[#e6e1d8] bg-white p-2 lg:flex-row lg:items-center">
        <div className="grid grid-cols-2 gap-2 lg:flex">
          <Link href={`/attendance?date=${previous}`} aria-label="Previous day" className="grid h-11 place-items-center rounded-2xl border border-[#e6e1d8] text-lg lg:w-11">‹</Link>
          <Link href={`/attendance?date=${next}`} aria-label="Next day" className="grid h-11 place-items-center rounded-2xl border border-[#e6e1d8] text-lg lg:w-11">›</Link>
        </div>
        <label className="min-w-0 text-sm text-[#6f6b64] lg:flex-1">
          <span className="sr-only">Date</span>
          <input type="date" name="date" defaultValue={data.date} className="h-11 w-full min-w-0 rounded-2xl border border-[#e6e1d8] px-3 text-[#1c1c1a]" />
        </label>
        <button className="h-11 w-full shrink-0 rounded-full bg-[#1c1c1a] px-5 text-sm text-white lg:w-auto">Show</button>
        <p className="hidden shrink-0 px-2 text-sm text-[#6f6b64] lg:block">{longDate(data.date)}</p>
      </form>

      {data.session.signedIn && !data.error && data.projects.length === 0 ? (
        <p className="rounded-[22px] border border-[#e6e1d8] bg-white px-5 py-8 text-sm text-[#8a857c]">No projects are visible on this account.</p>
      ) : null}

      <div className="grid gap-3 md:grid-cols-2">
        {data.projects.map((project) => (
          <Link
            key={project.id}
            href={`/attendance/${project.id}?date=${data.date}`}
            className="rounded-[22px] border border-[#e6e1d8] bg-white p-5 transition hover:border-[#1c1c1a]"
          >
            <p className="text-xs tracking-[0.14em] text-[#8a857c]">{project.code}</p>
            <h2 className="mt-1 text-xl font-semibold tracking-[-0.03em]">{project.name}</h2>
            <p className="mt-3 text-sm leading-6 text-[#6f6b64]">
              {project.lines === 0
                ? "No crew saved for this day."
                : `${project.headcount} on site · ${project.lines} ${project.lines === 1 ? "line" : "lines"}`}
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}
