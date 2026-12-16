// Checks the face-attendance migration (0020) and the worker register (0022) on an in-memory Postgres:
// browser sessions cannot forge or edit a face-verified time; the server (no auth.uid) can.
// Run: node scripts/check-face-attendance.mjs
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
await db.exec(`
  create schema if not exists auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb, raw_app_meta_data jsonb);
  create or replace function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
  create or replace function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
  create role authenticated; create role anon; create role service_role;
  create schema if not exists storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
  create or replace function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
  create publication supabase_realtime;
`);

for (const file of readdirSync("supabase/migrations").filter((name) => name.endsWith(".sql")).sort()) {
  try {
    await db.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));
  } catch (error) {
    throw new Error(`${file}: ${error.message}`);
  }
}
console.log("migrations applied");

let passed = 0;
function check(name, ok) {
  if (!ok) throw new Error(`FAIL ${name}`);
  passed += 1;
  console.log(`ok ${name}`);
}
async function refused(sql, pattern) {
  try {
    await db.exec(sql);
    return false;
  } catch (error) {
    return pattern.test(String(error.message));
  }
}
const as = (id) => db.exec(`create or replace function auth.uid() returns uuid language sql stable as $$ select ${id ? `'${id}'::uuid` : "null::uuid"} $$`);

const admin = "11111111-1111-1111-1111-111111111111";
const sup = "22222222-2222-2222-2222-222222222222";
await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${admin}', 'a@regal8.test', '{"full_name":"Owner"}'), ('${sup}', 's@regal8.test', '{"full_name":"Sup"}')`);
await db.exec(`update public.profiles set role = 'admin', active = true where id = '${admin}'`);
await db.exec(`update public.profiles set role = 'supervisor', active = true where id = '${sup}'`);
await as(admin);
await db.exec(`insert into public.clients (name) values ('Client')`);
const client = (await db.query(`select id from public.clients limit 1`)).rows[0].id;
await db.exec(`insert into public.projects (name, client_id, code) values ('Villa', '${client}', '')`);
const project = (await db.query(`select id from public.projects limit 1`)).rows[0].id;
await db.exec(`insert into public.project_members (project_id, user_id, assignment, can_edit) values ('${project}', '${sup}', 'supervisor', true)`);
await db.exec(`insert into public.workers (full_name, code, wage_type, wage_rate) values ('Ravi', '', 'daily', 120), ('Arun', '', 'daily', 120)`);
const [ravi, arun] = (await db.query(`select id from public.workers order by full_name desc`)).rows.map((row) => row.id);
await db.exec(`insert into public.daily_reports (project_id, report_date, status) values ('${project}', '2026-12-14', 'draft')`);
const report = (await db.query(`select id from public.daily_reports limit 1`)).rows[0].id;

check("site radius defaults to 150 m", (await db.query(`select site_radius_m from public.projects`)).rows[0].site_radius_m === 150);
check("radius outside 30-2000 refused", await refused(`update public.projects set site_radius_m = 5`, /projects_site_radius_check/));

// The server (service role: no auth.uid) records a scan and the IN time.
await as(null);
await db.exec(`insert into public.face_checks (project_id, worker_id, direction, result, work_date, clock_time) values ('${project}', '${ravi}', 'in', 'accepted', '2026-12-14', '07:58')`);
const scan = (await db.query(`select id from public.face_checks limit 1`)).rows[0].id;
await db.exec(`insert into public.attendance (daily_report_id, project_id, worker_id, work_date, status, time_in, wage_type, wage_rate, face_in_check) values ('${report}', '${project}', '${ravi}', '2026-12-14', 'present', '07:58', 'daily', 0, '${scan}')`);
check("server can write a face IN", (await db.query(`select count(*)::int n from public.attendance where face_in_check is not null`)).rows[0].n === 1);

// The supervisor, from the browser, tries to cheat.
await as(sup);
check("supervisor cannot move a face IN time", await refused(`update public.attendance set time_in = '06:00' where worker_id = '${ravi}'`, /IN time was set by a face check/));
check("supervisor cannot attach a scan to another row", await refused(
  `insert into public.attendance (daily_report_id, project_id, worker_id, work_date, status, time_in, time_out, wage_type, wage_rate, face_in_check) values ('${report}', '${project}', '${arun}', '2026-12-14', 'present', '08:00', '17:00', 'daily', 0, '${scan}')`,
  /only after a face and Emirates ID check-in/,
));
check("supervisor cannot clear the face link", await refused(`update public.attendance set face_in_check = null where worker_id = '${ravi}'`, /face scanner only/));
check("supervisor cannot delete a face row", await refused(`delete from public.attendance where worker_id = '${ravi}'`, /Owner \/ Admin/));
await db.exec(`update public.attendance set time_out = '17:00' where worker_id = '${ravi}'`);
check("supervisor can still type an OUT time when there is no face OUT", (await db.query(`select time_out::text from public.attendance where worker_id = '${ravi}'`)).rows[0].time_out === "17:00:00");
const manual = (day) => `insert into public.attendance (daily_report_id, project_id, worker_id, work_date, status, time_in, time_out, wage_type, wage_rate) values ('${report}', '${project}', '${arun}', '${day}', 'present', '08:00', '17:00', 'daily', 0)`;
check("supervisor cannot type a worker into the list", await refused(manual("2026-12-14"), /only after a face and Emirates ID check-in/));
await as(admin);
check("owner cannot type a worker into the list either", await refused(manual("2026-12-14"), /only after a face and Emirates ID check-in/));
// A line from before this rule (written here as the server) stays editable but cannot be moved.
await as(null);
await db.exec(manual("2026-12-14"));
await as(sup);
await db.exec(`update public.attendance set time_out = '18:00', headcount = 3 where worker_id = '${arun}'`);
check("older typed lines can still be corrected", (await db.query(`select time_out::text t, headcount h from public.attendance where worker_id = '${arun}'`)).rows.every((row) => row.t === "18:00:00" && row.h === 3));
check("a line cannot be moved to another worker", await refused(`update public.attendance set worker_id = '${ravi}', work_date = '2026-12-13' where worker_id = '${arun}'`, /cannot be moved/));
check("a face check-in counts one person", await refused(`update public.attendance set headcount = 5 where worker_id = '${ravi}'`, /counts one person/));

// Emirates ID: one ID, one worker, right shape.
await as(null);
await db.exec(`insert into public.worker_ids (worker_id, emirates_id) values ('${ravi}', '784199012345671')`);
check("one Emirates ID cannot be two workers", await refused(`insert into public.worker_ids (worker_id, emirates_id) values ('${arun}', '784199012345671')`, /worker_ids_emirates_id_key/));
check("a short Emirates ID is refused", await refused(`insert into public.worker_ids (worker_id, emirates_id) values ('${arun}', '7841990')`, /check/));
check("only freelance or contract", await refused(`update public.workers set engagement = 'other' where id = '${arun}'`, /workers_engagement_check/));

// Days worked: second project, an absent day and a half day.
await db.exec(`insert into public.projects (name, client_id, code) values ('Tower', '${client}', '')`);
const tower = (await db.query(`select id from public.projects where name = 'Tower'`)).rows[0].id;
await db.exec(`insert into public.worker_projects (worker_id, project_id) values ('${arun}', '${project}'), ('${arun}', '${tower}')`);
for (const [where, day, status] of [[project, "2026-12-11", "half_day"], [project, "2026-12-12", "absent"], [tower, "2026-12-13", "present"]]) {
  const made = (await db.query(`insert into public.daily_reports (project_id, report_date, status) values ('${where}', '${day}', 'draft') returning id`)).rows[0].id;
  await db.exec(`insert into public.attendance (daily_report_id, project_id, worker_id, work_date, status, time_in, time_out, wage_type, wage_rate) values ('${made}', '${where}', '${arun}', '${day}', '${status}', '08:00', '17:00', 'daily', 0)`);
}
await as(sup);
const worked = (await db.query(`select * from public.worker_days('${project}')`)).rows;
check("days worked: 2 here, 3 in all, absent not counted", worked.length === 1 && worked[0].days_here === 2 && worked[0].days_total === 3);
check("no days shown for a project that is not theirs", (await db.query(`select * from public.worker_days('${tower}')`)).rows.length === 0);
const ids = (await db.query(`select has_table_privilege('authenticated', 'public.worker_ids', 'select') s, has_table_privilege('authenticated', 'public.worker_ids', 'insert') i, has_table_privilege('anon', 'public.worker_ids', 'select') a, has_column_privilege('authenticated', 'public.workers', 'engagement', 'select') e, has_column_privilege('authenticated', 'public.workers', 'wage_rate', 'select') w`)).rows[0];
check("browser roles cannot read or write Emirates IDs", !ids.s && !ids.i && !ids.a);
check("freelance / contract is readable, the wage still is not", ids.e && !ids.w);
const viewRow = (await db.query(`select face_in_check from public.attendance_for_user where worker_id = '${ravi}'`)).rows[0];
check("view exposes the face link", viewRow.face_in_check === scan);

// Biometric tables are closed to browser roles (grants are the gate; checked via privileges).
const grants = (await db.query(`select has_table_privilege('authenticated', 'public.worker_faces', 'select') s, has_table_privilege('authenticated', 'public.face_challenges', 'select') c, has_table_privilege('authenticated', 'public.face_checks', 'insert') i, has_table_privilege('authenticated', 'public.face_checks', 'select') r`)).rows[0];
check("browser roles cannot read enrolled faces", grants.s === false);
check("browser roles cannot read challenges", grants.c === false);
check("browser roles cannot insert scans", grants.i === false);
check("browser roles may read scans (RLS limits rows)", grants.r === true);

await as(admin);
await db.exec(`delete from public.attendance where worker_id = '${ravi}'`);
check("owner can delete a face row", (await db.query(`select count(*)::int n from public.attendance where worker_id = '${ravi}'`)).rows[0].n === 0);

// 0026: Worker IDs, enrolment status, manual exceptions, verification and history.
await as(sup);
await db.exec(`insert into public.workers (full_name, code, created_by) values ('Typed', 'WRK-001', '${sup}')`);
const typed = (await db.query(`select id, code from public.workers where full_name = 'Typed'`)).rows[0];
check("a typed Worker ID is ignored and numbered", /^WRK-\d{3,}$/.test(typed.code) && typed.code !== "WRK-001");
check("a Worker ID cannot be changed", await refused(`update public.workers set code = 'WRK-999' where id = '${typed.id}'`, /cannot be changed/));
check("enrolment status cannot be set from a browser", await refused(`update public.workers set face_status = 'enrolled' where id = '${typed.id}'`, /scanner only/));
await as(null);
check("Worker IDs are unique", (await db.query(`select count(*)::int n, count(distinct code)::int d from public.workers`)).rows.every((row) => row.n === row.d));
await db.exec(`insert into public.worker_projects (worker_id, project_id) values ('${ravi}', '${project}'), ('${ravi}', '${tower}')`);
const ask = (where, why, day = "2026-12-15") => `insert into public.attendance_exceptions (project_id, worker_id, work_date, status, time_in, reason, requested_by) values ('${where}', '${ravi}', '${day}', 'present', '08:00', '${why}', '${sup}')`;
check("an exception needs a reason", await refused(ask(project, "  x  "), /reason_check/));
await db.exec(ask(project, "Camera is damaged"));
check("one open request per worker and day", await refused(ask(project, "Camera is damaged"), /one_open/));
await db.exec(ask(tower, "Camera is damaged"));
const exception = (await db.query(`select id from public.attendance_exceptions where project_id = '${project}'`)).rows[0].id;
const day15 = (await db.query(`insert into public.daily_reports (project_id, report_date, status) values ('${project}', '2026-12-15', 'draft') returning id`)).rows[0].id;
const line15 = (extra, worker = ravi) => `insert into public.attendance (daily_report_id, project_id, worker_id, work_date, status, time_in, wage_type, wage_rate, verification, exception_id) values ('${day15}', '${project}', '${worker}', '2026-12-15', ${extra})`;
await db.exec(line15(`'present', '08:00', 'daily', 0, 'manual', '${exception}'`));
check("same worker, project and day cannot be marked twice", await refused(line15(`'present', '09:00', 'daily', 0, 'none', null`), /attendance_project_id_worker_id_work_date_key/));
await db.exec(line15(`'absent', null, 'daily', 0, 'none', null`, arun));
await as(sup);
check("manual cannot be relabelled as face verified", await refused(`update public.attendance set verification = 'face' where exception_id = '${exception}'`, /scanner or an approved exception/));
check("supervisor cannot change an approved exception's time", await refused(`update public.attendance set time_in = '07:00' where exception_id = '${exception}'`, /approved exception/));
check("supervisor cannot delete a manual line", await refused(`delete from public.attendance where exception_id = '${exception}'`, /Owner \/ Admin/));
check("absent cannot be turned into present by hand", await refused(`update public.attendance set status = 'present', time_in = '08:00' where worker_id = '${arun}' and work_date = '2026-12-15'`, /needs a face check/));

// The real gate: the same questions asked as the signed-in database role, with row rules on.
const asRole = async (sql) => {
  await db.exec("set role authenticated");
  try {
    return (await db.query(sql)).rows;
  } catch (error) {
    return String(error.message);
  } finally {
    await db.exec("reset role");
  }
};
const worker = "33333333-3333-3333-3333-333333333333";
await as(null);
await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${worker}', 'w@regal8.test', '{"full_name":"Ravi"}')`);
await db.exec(`update public.profiles set active = true where id = '${worker}'`);
await db.exec(`insert into public.project_members (project_id, user_id, assignment, can_edit) values ('${project}', '${worker}', 'employee', false)`);
await db.exec(`update public.workers set user_id = '${worker}' where id = '${ravi}'`);
await db.exec(`insert into public.worker_identity_log (worker_id, action, done_by) values ('${ravi}', 'enrolled', '${admin}')`);
for (const [who, name] of [[sup, "supervisor"], [worker, "employee"], [admin, "owner"]]) {
  await as(who);
  for (const table of ["worker_faces", "worker_ids", "face_challenges"]) check(`${name} cannot read ${table}`, /permission denied/.test(String(await asRole(`select * from public.${table}`))));
  check(`${name} cannot write an exception directly`, /permission denied/.test(String(await asRole(ask(project, "Forged reason", "2026-12-16")))));
  check(`${name} cannot approve directly`, /permission denied/.test(String(await asRole(`update public.attendance_exceptions set state = 'approved'`))));
}
await as(sup);
check("supervisor sees requests of their project only", (await asRole(`select project_id from public.attendance_exceptions`)).length === 1);
check("supervisor cannot read the identity log", (await asRole(`select * from public.worker_identity_log`)).length === 0);
check("supervisor history covers their project only", (await asRole(`select distinct project_id from public.attendance_history()`)).every((row) => row.project_id === project));
const sheet = await asRole(`select worker_id, status, time_in, time_out, verification, exception_id, supervisor_note from public.attendance where project_id = '${project}'`);
check("supervisor can read every column the daily list and day save ask for", Array.isArray(sheet) && sheet.length > 0);
check("wages on a line stay hidden from a supervisor", /permission denied/.test(String(await asRole(`select final_wage from public.attendance`))));
check("history filters by verification and status", (await asRole(`select * from public.attendance_history(p_verification => 'manual')`)).length === 1 && (await asRole(`select * from public.attendance_history(p_status => 'absent', p_from => '2026-12-15')`)).length === 1);
await as(worker);
check("employee sees no requests", (await asRole(`select * from public.attendance_exceptions`)).length === 0);
const mine = await asRole(`select distinct worker_id from public.attendance_history()`);
check("employee history shows only their own lines", mine.length === 1 && mine[0].worker_id === ravi);
await as(admin);
check("owner sees every request", (await asRole(`select * from public.attendance_exceptions`)).length === 2);
check("owner sees both projects in history", (await asRole(`select distinct project_id from public.attendance_history()`)).length === 2);
check("one worker, two projects, one ID", (await db.query(`select count(*)::int n from public.worker_projects where worker_id = '${ravi}'`)).rows[0].n === 2);
// Running the migration a second time must change nothing and not fail.
await as(null);
const before = (await db.query(`select count(*)::int a from public.attendance`)).rows[0].a;
await db.exec(readFileSync("supabase/migrations/0026_verified_attendance.sql", "utf8"));
check("the migration can be run twice", (await db.query(`select count(*)::int a from public.attendance`)).rows[0].a === before);

console.log(`face attendance checks: ${passed} passed`);
