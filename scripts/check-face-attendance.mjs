// Checks the face-attendance migration (0020) on an in-memory Postgres:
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
  /face scanner only/,
));
check("supervisor cannot clear the face link", await refused(`update public.attendance set face_in_check = null where worker_id = '${ravi}'`, /face scanner only/));
check("supervisor cannot delete a face row", await refused(`delete from public.attendance where worker_id = '${ravi}'`, /Owner \/ Admin/));
await db.exec(`update public.attendance set time_out = '17:00' where worker_id = '${ravi}'`);
check("supervisor can still type an OUT time when there is no face OUT", (await db.query(`select time_out::text from public.attendance where worker_id = '${ravi}'`)).rows[0].time_out === "17:00:00");
await db.exec(`insert into public.attendance (daily_report_id, project_id, worker_id, work_date, status, time_in, time_out, wage_type, wage_rate) values ('${report}', '${project}', '${arun}', '2026-12-14', 'present', '08:00', '17:00', 'daily', 0)`);
check("manual lines still work", (await db.query(`select count(*)::int n from public.attendance`)).rows[0].n === 2);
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

console.log(`face attendance checks: ${passed} passed`);
