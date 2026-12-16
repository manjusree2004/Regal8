import Link from "@/components/intent-link";
import { DailyAttendance, ExceptionList, type DailyWorker, type ExceptionRow } from "@/components/daily-attendance";
import { FaceScanner } from "@/components/face-scanner";
import { WorkerRegister, type RegisterWorker } from "@/components/worker-register";
import { showEmiratesId } from "@/lib/worker-rules";
import { uaeClock } from "@/lib/face-rules";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";
import { loadStudioList } from "@/lib/studio-options";

export const dynamic = "force-dynamic";

const tabs = [
  { key: "scan", label: "Daily" },
  { key: "enrol", label: "Workers" },
  { key: "exceptions", label: "Manual" },
  { key: "site", label: "Site" },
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
  const [workerRows, faceRows, cardRows, checks, days, trades, lines, requests] = await Promise.all([
    ids.length ? supabase.from("workers").select("id, full_name, code, trade, phone, engagement, agreed_days, joined_on, nationality, emergency_contact, face_status").in("id", ids).eq("status", "active").order("full_name") : Promise.resolve({ data: [], error: null }),
    ids.length && tab !== "site" ? admin.from("worker_faces").select("worker_id, enrolled_at").in("worker_id", ids) : Promise.resolve({ data: [], error: null }),
    ids.length && tab !== "site" ? admin.from("worker_ids").select("worker_id, emirates_id, expires_on, photo_path").in("worker_id", ids) : Promise.resolve({ data: [], error: null }),
    tab === "scan" ? supabase.from("face_checks").select("id, worker_id, direction, result, outcome, reason, clock_time, distance_m, match_score, marked_at").eq("project_id", projectId).eq("work_date", today).order("checked_at", { ascending: false }).limit(40) : Promise.resolve({ data: [], error: null }),
    tab === "enrol" ? supabase.rpc("worker_days", { target_project: projectId }) : Promise.resolve({ data: [], error: null }),
    tab === "enrol" ? loadStudioList("worker_trade") : Promise.resolve({ names: [] as string[] }),
    tab === "scan" ? supabase.from("attendance").select("worker_id, status, time_in, time_out, verification").eq("project_id", projectId).eq("work_date", today) : Promise.resolve({ data: [], error: null }),
    tab === "scan" || tab === "exceptions"
      ? admin.from("attendance_exceptions").select("id, worker_id, work_date, status, time_in, time_out, reason, state, requested_at, decision_note, workers(full_name, code), asked:profiles!attendance_exceptions_requested_by_fkey(full_name), decided:profiles!attendance_exceptions_decided_by_fkey(full_name)").eq("project_id", projectId).order("requested_at", { ascending: false }).limit(60)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const failed = workerRows.error ?? cardRows.error ?? checks.error ?? lines.error ?? requests.error;
  if (failed) return <Notice>{/face_status|outcome|verification|attendance_exceptions/.test(failed.message) ? "Apply database migration 0026_verified_attendance.sql and 0027_attendance_columns.sql first." : failed.message}</Notice>;
  const faces = new Map((faceRows.data ?? []).map((row) => [row.worker_id as string, row.enrolled_at as string]));
  const cards = new Map((cardRows.data ?? []).map((row) => [row.worker_id as string, row]));
  const worked = new Map(((days.data ?? []) as { worker_id: string; days_here: number; days_total: number }[]).map((row) => [row.worker_id, row]));
  // "Enrolled" without a saved face code cannot be verified; say so instead of failing at the gate.
  const faceStatus = (id: string, saved: string) => (saved === "enrolled" && !faces.has(id) ? "unavailable" : saved);
  const workers: RegisterWorker[] = (workerRows.data ?? []).map((row) => ({
    id: row.id,
    name: row.full_name,
    code: row.code,
    trade: row.trade,
    phone: row.phone,
    engagement: row.engagement,
    agreedDays: row.agreed_days,
    joinedOn: row.joined_on,
    nationality: row.nationality,
    emergency: row.emergency_contact,
    daysHere: worked.get(row.id)?.days_here ?? 0,
    daysTotal: worked.get(row.id)?.days_total ?? 0,
    enrolled: faces.has(row.id),
    faceStatus: faceStatus(row.id, row.face_status),
    enrolledOn: faces.has(row.id) ? uaeClock(new Date(faces.get(row.id)!)).date : null,
    // The number and the photo go only to an Owner / Admin; a supervisor learns that it is saved.
    hasId: cards.has(row.id),
    idExpired: Boolean(cards.get(row.id)?.expires_on && cards.get(row.id)!.expires_on < today),
    emiratesId: isAdmin && cards.has(row.id) ? showEmiratesId(cards.get(row.id)!.emirates_id) : null,
    idExpiry: isAdmin ? cards.get(row.id)?.expires_on ?? null : null,
    hasCard: isAdmin && Boolean(cards.get(row.id)?.photo_path),
  }));
  const waiting = new Set((requests.data ?? []).filter((row) => row.state === "pending" && row.work_date === today).map((row) => row.worker_id as string));
  const lineOf = new Map((lines.data ?? []).map((row) => [row.worker_id as string, row]));
  const daily: DailyWorker[] = workers.map((worker) => {
    const line = lineOf.get(worker.id);
    return {
      id: worker.id, name: worker.name, code: worker.code, trade: worker.trade, faceStatus: worker.faceStatus, enrolled: worker.enrolled, hasId: worker.hasId, idExpired: worker.idExpired,
      status: line?.status ?? null, timeIn: line?.time_in?.slice(0, 5) ?? null, timeOut: line?.time_out?.slice(0, 5) ?? null,
      verification: line?.verification ?? "none", waiting: waiting.has(worker.id),
    };
  });
  type Named = { full_name: string; code?: string } | null;
  const exceptions: ExceptionRow[] = (requests.data ?? []).map((row) => {
    const at = uaeClock(new Date(row.requested_at));
    return {
      id: row.id, worker: (row.workers as unknown as Named)?.full_name ?? "Worker", code: (row.workers as unknown as Named)?.code ?? "", date: row.work_date,
      status: row.status, timeIn: row.time_in.slice(0, 5), timeOut: row.time_out?.slice(0, 5) ?? null, reason: row.reason, state: row.state,
      askedBy: (row.asked as unknown as Named)?.full_name ?? "Unknown", askedAt: `${at.date} ${at.time}`, decidedBy: (row.decided as unknown as Named)?.full_name ?? null, note: row.decision_note,
    };
  });
  const names = new Map(workers.map((worker) => [worker.id, worker.name]));
  const site = project.data.site_lat !== null && project.data.site_lng !== null
    ? { lat: Number(project.data.site_lat), lng: Number(project.data.site_lng), radius: Number(project.data.site_radius_m) }
    : null;
  const passed = (checks.data ?? []).filter((row) => row.outcome === "verified" || (!row.outcome && row.result === "accepted")).length;
  const marked = daily.filter((worker) => worker.status).length;

  return (
    <section className="mx-auto max-w-2xl space-y-3">
      <div>
        <Link href={`/attendance/${projectId}?date=${today}`} className="text-sm text-[#6f6b64] underline-offset-4 hover:underline">Back to the attendance sheet</Link>
        <h1 className="mt-1 text-2xl font-semibold tracking-[-0.03em] md:text-[32px]">{{ scan: "Daily attendance", enrol: "Workers", exceptions: "Manual requests", site: "Site location" }[tab]}</h1>
        <p className="mt-1 text-sm leading-6 text-[#6f6b64]">
          {project.data.code} · {project.data.name}.{tab === "scan" ? ` ${marked} of ${daily.length} marked today. The time comes from the server clock (UAE).` : ""}
        </p>
      </div>

      <nav className="grid grid-cols-4 gap-1 rounded-full border border-[#e6e1d8] bg-white p-1 text-center text-sm">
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

      {tab === "scan" && !site ? <Notice>No site location yet. Face checks are refused until an Owner / Admin sets it under Site, standing at the site. Manual requests still work.</Notice> : null}
      {tab === "enrol" ? <WorkerRegister projectId={projectId} workers={workers} isAdmin={isAdmin} today={today} trades={trades.names} /> : null}
      {tab === "exceptions" ? <ExceptionList projectId={projectId} rows={exceptions} isAdmin={isAdmin} /> : null}
      {tab === "site" ? <FaceScanner projectId={projectId} mode="site" isAdmin={isAdmin} site={site} /> : null}
      {tab === "scan" ? <DailyAttendance projectId={projectId} workers={daily} isAdmin={isAdmin} site={site} /> : null}

      {tab === "scan" ? (
        <details className="rounded-[22px] border border-[#e6e1d8] bg-white p-4">
          <summary className="cursor-pointer text-sm font-medium">Today&apos;s scans ({passed} verified, {(checks.data ?? []).length - passed} refused)</summary>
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
