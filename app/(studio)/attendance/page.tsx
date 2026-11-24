import Link from "next/link";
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
    <section className="space-y-5">
      <div>
        <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Attendance</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6f6b64]">
          Open a project, then mark the people on site. Type each name. They do not need a sign-in. Present, absent, half day, sick leave, hours, and wages are saved on that project.
        </p>
      </div>

      {data.error ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">{data.error}</p> : null}

      <form action="/attendance" className="flex flex-wrap items-end gap-3 rounded-[22px] border border-[#e6e1d8] bg-white p-3">
        <div className="flex items-center gap-2">
          <Link href={`/attendance?date=${previous}`} className="grid h-12 w-12 place-items-center rounded-2xl border border-[#e6e1d8] text-lg">‹</Link>
          <Link href={`/attendance?date=${next}`} className="grid h-12 w-12 place-items-center rounded-2xl border border-[#e6e1d8] text-lg">›</Link>
        </div>
        <label className="text-sm text-[#6f6b64]">
          Date
          <input type="date" name="date" defaultValue={data.date} className="mt-1 h-12 rounded-2xl border border-[#e6e1d8] px-3 text-[#1c1c1a]" />
        </label>
        <button className="h-12 rounded-full bg-[#1c1c1a] px-5 text-sm text-white">Show</button>
        <p className="pb-3 text-sm text-[#6f6b64]">{longDate(data.date)}</p>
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
              {project.marked === 0
                ? "No marks saved for this day."
                : `${project.present} present · ${project.absent} absent · ${project.halfDay} half day · ${project.sickLeave} sick leave · ${project.leave} leave`}
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}
