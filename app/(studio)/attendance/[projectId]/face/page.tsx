import Link from "@/components/intent-link";
import { FaceScanner, type FaceWorker } from "@/components/face-scanner";
import { uaeClock } from "@/lib/face-rules";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

const tabs = [
  { key: "scan", label: "Check IN / OUT" },
  { key: "enrol", label: "Enrol faces" },
  { key: "site", label: "Site location" },
] as const;

type Tab = (typeof tabs)[number]["key"];

function Notice({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">{children}</p>;
}

export default async function FaceAttendancePage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { projectId } = await params;
  const wanted = (await searchParams).tab;
  const tab: Tab = tabs.some((item) => item.key === wanted) ? (wanted as Tab) : "scan";
  const session = await loadStudioSession();
  const supabase = await createClient();
  const admin = createAdminClient();
  if (!session.signedIn || !supabase) return <Notice>Sign in to use face check-in.</Notice>;
  if (!admin) return <Notice>The server key is missing, so face check-in cannot run.</Notice>;

  const [owner, editor, project] = await Promise.all([
    supabase.rpc("is_admin"),
    supabase.rpc("member_flag", { target_project: projectId, flag: "can_edit" }),
    supabase.from("projects").select("id, name, code, site_lat, site_lng, site_radius_m").eq("id", projectId).maybeSingle(),
  ]);
  const isAdmin = owner.data === true;
  if (!isAdmin && editor.data !== true) return <Notice>Only an Owner / Admin or this project&apos;s supervisor can use face check-in.</Notice>;
  if (project.error) {
    return <Notice>{/site_lat/.test(project.error.message) ? "Apply database migration 0020_face_attendance.sql first." : project.error.message}</Notice>;
  }
  if (!project.data) return <Notice>That project is not on your account.</Notice>;

  const today = uaeClock(new Date()).date;
  const linked = await supabase.from("worker_projects").select("worker_id").eq("project_id", projectId);
  const ids = (linked.data ?? []).map((row) => row.worker_id as string);
  const [workerRows, faceRows, checks] = await Promise.all([
    ids.length ? supabase.from("workers").select("id, full_name, code, trade").in("id", ids).eq("status", "active").order("full_name") : Promise.resolve({ data: [], error: null }),
    ids.length ? admin.from("worker_faces").select("worker_id").in("worker_id", ids) : Promise.resolve({ data: [], error: null }),
    supabase.from("face_checks").select("id, worker_id, direction, result, reason, clock_time, distance_m, match_score").eq("project_id", projectId).eq("work_date", today).order("checked_at", { ascending: false }).limit(40),
  ]);
  const enrolled = new Set((faceRows.data ?? []).map((row) => row.worker_id as string));
  const workers: FaceWorker[] = (workerRows.data ?? []).map((row) => ({ id: row.id, name: row.full_name, code: row.code, trade: row.trade, enrolled: enrolled.has(row.id) }));
  const names = new Map(workers.map((worker) => [worker.id, worker.name]));
  const site = project.data.site_lat !== null && project.data.site_lng !== null
    ? { lat: Number(project.data.site_lat), lng: Number(project.data.site_lng), radius: Number(project.data.site_radius_m) }
    : null;
  const accepted = (checks.data ?? []).filter((row) => row.result === "accepted");

  return (
    <section className="mx-auto max-w-2xl space-y-3">
      <div>
        <Link href={`/attendance/${projectId}?date=${today}`} className="text-sm text-[#6f6b64] underline-offset-4 hover:underline">Back to the attendance sheet</Link>
        <h1 className="mt-1 text-2xl font-semibold tracking-[-0.03em] md:text-[32px]">Face check-in</h1>
        <p className="mt-1 text-sm leading-6 text-[#6f6b64]">
          {project.data.code} · {project.data.name}. The time comes from the server clock (UAE), never from the phone.
        </p>
      </div>

      <nav className="grid grid-cols-3 gap-1 rounded-full border border-[#e6e1d8] bg-white p-1 text-center text-sm">
        {tabs.map((item) => (
          <Link
            key={item.key}
            href={`/attendance/${projectId}/face?tab=${item.key}`}
            className={`rounded-full px-2 py-2.5 ${tab === item.key ? "bg-[#1c1c1a] text-white" : "text-[#6f6b64]"}`}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {tab === "scan" && !site ? <Notice>No site location yet. An Owner / Admin opens Site location while standing at the site.</Notice> : null}
      {tab === "scan" && workers.length > 0 && enrolled.size === 0 ? <Notice>No worker on this project has an enrolled face yet. Use Enrol faces first.</Notice> : null}
      {tab === "enrol" && workers.length === 0 ? <Notice>No workers on this project yet. Add them on the attendance sheet first.</Notice> : null}

      <FaceScanner key={tab} projectId={projectId} mode={tab} workers={workers} isAdmin={isAdmin} site={site} />

      {tab === "scan" ? (
        <details className="rounded-[22px] border border-[#e6e1d8] bg-white p-4" open={accepted.length > 0}>
          <summary className="cursor-pointer text-sm font-medium">Today&apos;s scans ({accepted.length} recorded, {(checks.data ?? []).length - accepted.length} refused)</summary>
          {(checks.data ?? []).length === 0 ? (
            <p className="mt-2 text-sm text-[#8a857c]">No scans yet today.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[#f0ece6] text-sm">
              {(checks.data ?? []).map((row) => (
                <li key={row.id} className="flex items-start justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{row.worker_id ? names.get(row.worker_id) ?? "Worker" : "Not matched"}</span>
                    {row.result === "refused" ? <span className="block text-xs text-[#8a4032]">{row.reason}</span> : (
                      <span className="block text-xs text-[#8a857c]">match {Math.round(Number(row.match_score ?? 0) * 100)}%{row.distance_m !== null ? ` · ${row.distance_m} m from site` : ""}</span>
                    )}
                  </span>
                  <span className={`shrink-0 ${row.result === "accepted" ? "text-[#3f6b3a]" : "text-[#8a857c]"}`}>
                    {row.result === "accepted" ? (row.direction === "in" ? "IN" : "OUT") : "Refused"} {String(row.clock_time).slice(0, 5)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </details>
      ) : null}
    </section>
  );
}
