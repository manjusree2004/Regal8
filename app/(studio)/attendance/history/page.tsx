import { FileButton } from "@/components/file-button";
import Link from "@/components/intent-link";
import { loadHistory, readHistoryFilters } from "@/lib/attendance-history";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";
import { attendanceLabel, attendanceStatuses, verificationLabel, verifications } from "@/lib/worker-rules";

export const dynamic = "force-dynamic";
const pageSize = 50;
const field = "mt-1 h-11 w-full min-w-0 rounded-xl border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]";

export default async function AttendanceHistoryPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const raw = await searchParams;
  const filters = readHistoryFilters(raw);
  const page = Math.max(1, Math.min(10_000, Number.parseInt(raw.page ?? "1", 10) || 1));
  const session = await loadStudioSession();
  const supabase = await createClient();
  if (!session.signedIn || !supabase) return <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">Sign in to open attendance history.</p>;
  const [history, projects, workers] = await Promise.all([
    loadHistory(filters, pageSize, (page - 1) * pageSize),
    supabase.from("projects").select("id, name").order("name"),
    supabase.from("workers").select("id, full_name, code").order("full_name").limit(1000),
  ]);
  const query = new URLSearchParams(Object.entries(filters).filter((entry): entry is [string, string] => Boolean(entry[1])));
  const pageHref = (to: number) => {
    const next = new URLSearchParams(query);
    next.set("page", String(to));
    return `/attendance/history?${next}`;
  };
  const pages = Math.max(1, Math.ceil(history.total / pageSize));

  return (
    <section className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link href="/attendance" className="text-sm text-[#6f6b64] underline-offset-4 hover:underline">Attendance</Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.03em] md:text-[32px]">Attendance history</h1>
        </div>
        <FileButton href={`/attendance/history/export?${query}`} className="inline-flex h-11 items-center justify-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm">Export this list</FileButton>
      </div>
      <form action="/attendance/history" className="grid grid-cols-2 gap-3 rounded-[22px] border border-[#e6e1d8] bg-white p-4 text-sm text-[#6f6b64] lg:grid-cols-4">
        <label className="col-span-2 block min-w-0 lg:col-span-1">Project<select name="project" defaultValue={filters.project ?? ""} className={field}><option value="">All projects</option>{(projects.data ?? []).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
        <label className="col-span-2 block min-w-0 lg:col-span-1">Worker<select name="worker" defaultValue={filters.worker ?? ""} className={field}><option value="">All workers</option>{(workers.data ?? []).map((row) => <option key={row.id} value={row.id}>{row.full_name} ({row.code})</option>)}</select></label>
        <label className="block min-w-0">From<input type="date" name="from" defaultValue={filters.from ?? ""} className={field} /></label>
        <label className="block min-w-0">To<input type="date" name="to" defaultValue={filters.to ?? ""} className={field} /></label>
        <label className="block min-w-0">Status<select name="status" defaultValue={filters.status ?? ""} className={field}><option value="">All</option>{attendanceStatuses.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
        <label className="block min-w-0">Verification<select name="verification" defaultValue={filters.verification ?? ""} className={field}><option value="">All</option>{verifications.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
        <button className="h-11 self-end rounded-full bg-[#1c1c1a] px-5 text-sm text-white">Show</button>
        <Link href="/attendance/history" className="inline-flex h-11 items-center justify-center self-end rounded-full border border-[#e6e1d8] px-5 text-sm text-[#1c1c1a]">Clear</Link>
      </form>
      {history.error ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">{history.error}</p> : null}
      {!history.error && history.rows.length === 0 ? <p className="rounded-[22px] border border-[#e6e1d8] bg-white px-5 py-10 text-sm text-[#8a857c]">No attendance matches these filters.</p> : null}
      {history.rows.length > 0 ? (
        <ul className="divide-y divide-[#f0ece6] rounded-[22px] border border-[#e6e1d8] bg-white px-4 text-sm">
          {history.rows.map((row) => (
            <li key={row.id} className="grid grid-cols-2 gap-x-4 gap-y-1 py-3 md:grid-cols-[7rem_1.4fr_1.2fr_6rem_9rem_10rem] md:items-center">
              <span className="text-[#6f6b64]">{row.work_date}</span>
              <span className="min-w-0 text-right md:text-left"><span className="block break-words font-medium">{row.worker_name}</span><span className="text-xs text-[#8a857c]">{row.worker_code}</span></span>
              <span className="min-w-0 break-words text-[#6f6b64]">{row.project_name}</span>
              <span className="text-right md:text-left">{attendanceLabel(row.status)}</span>
              <span className="text-[#6f6b64]">{row.time_in ? `${row.time_in.slice(0, 5)} - ${row.time_out?.slice(0, 5) ?? "open"}` : "No time"}</span>
              <span className={`text-right md:text-left ${row.verification === "face" ? "text-[#3f6b3a]" : row.verification === "manual" ? "text-[#7a5a1e]" : "text-[#8a857c]"}`}>{verificationLabel(row.verification)}</span>
              {row.reason ? <span className="col-span-full break-words text-xs text-[#8a857c]">Reason: {row.reason}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {pages > 1 ? (
        <div className="flex items-center justify-between text-sm">
          {page > 1 ? <Link href={pageHref(page - 1)} className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] bg-white px-4">Newer</Link> : <span />}
          <span className="text-[#6f6b64]">Page {page} of {pages}</span>
          {page < pages ? <Link href={pageHref(page + 1)} className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] bg-white px-4">Older</Link> : <span />}
        </div>
      ) : null}
    </section>
  );
}
