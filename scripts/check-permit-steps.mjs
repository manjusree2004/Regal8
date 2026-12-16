// Checks the permit tracker (0028) on an in-memory Postgres with every migration applied.
// Run: node scripts/check-permit-steps.mjs
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { permitSteps, permitSummary } from "../lib/permit-process.ts";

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
await as(admin);
await db.exec(`insert into public.projects (name, client_id, code) values ('Other', '${client}', '')`);
const other = (await db.query(`select id from public.projects where name = 'Other'`)).rows[0].id;
const rep = "33333333-3333-3333-3333-333333333333";
const costs = "44444444-4444-4444-4444-444444444444";
await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${rep}', 'c@regal8.test', '{"full_name":"Rep"}'), ('${costs}', 'd@regal8.test', '{"full_name":"Costs"}')`);
await as(null);
await db.exec(`update public.profiles set role = 'client_rep', active = true where id = '${rep}'; update public.profiles set role = 'supervisor', active = true where id = '${costs}'`);
await as(admin);
await db.exec(`insert into public.project_members (project_id, user_id, assignment, can_view) values ('${project}', '${rep}', 'client_rep', true)`);
await db.exec(`insert into public.project_members (project_id, user_id, assignment, can_view, can_edit, can_view_costs) values ('${project}', '${costs}', 'supervisor', true, true, true)`);
await db.exec(`insert into public.documents (project_id, category, title, current_path) values ('${project}', 'drawings', 'Permit copy', 'data:application/pdf;base64,AA'), ('${other}', 'drawings', 'Elsewhere', 'data:application/pdf;base64,AA')`);
const [mine, elsewhere] = (await db.query(`select id from public.documents order by title desc`)).rows.map((row) => row.id);

// Runs as a signed-in browser session: that person, with the authenticated role's own grants.
async function user(id, sql) {
  await as(id);
  await db.exec("set role authenticated");
  try { return { rows: (await db.query(sql)).rows }; } catch (error) { return { error: String(error.message) }; } finally { await db.exec("reset role"); }
}
const save = (id, args, where = project) => user(id, `select public.save_permit_step('${where}', ${args})`);
const read = async (id, where = project) => (await user(id, `select *, due_on::text due, done_on::text done from public.permit_steps_for('${where}')`)).rows;
const today = (await db.query(`select (now() at time zone 'Asia/Dubai')::date::text d`)).rows[0].d;

check("an admin can save a step", !(await save(admin, `2, 'in_progress', '2026-12-20', null, ' MUN-77 ', 'Sent', '${mine}', 200`)).error);
let [row] = await read(admin);
check("the step reads back with its file and fee", row.step_no === 2 && row.state === "in_progress" && row.due === "2026-12-20" && row.reference === "MUN-77" && row.document_title === "Permit copy" && Number(row.fee_paid) === 200 && row.updated_by_name === "Owner");
check("a supervisor who cannot see costs does not get the fee", (await read(sup))[0].fee_paid === null);
check("that supervisor can still save the step", !(await save(sup, `2, 'done', '2026-12-20', null, 'MUN-77', 'Approved', '${mine}', 999`)).error);
[row] = await read(admin);
check("their save keeps the fee as it was", Number(row.fee_paid) === 200 && row.updated_by_name === "Sup");
check("done without a date is dated today in the UAE", row.state === "done" && row.done === today);
check("a supervisor with cost access sees and changes the fee", Number((await read(costs))[0].fee_paid) === 200 && !(await save(costs, `2, 'done', null, '2026-12-01', null, null, null, 250`)).error && Number((await read(admin))[0].fee_paid) === 250);
check("reopening a step clears its done date", !(await save(sup, `2, 'in_progress'`)).error && (await read(admin))[0].done === null);
check("a done date in the future is refused", /future/.test((await save(admin, `3, 'done', null, '2099-01-01'`)).error));
check("an unknown status is refused", /check constraint/.test((await save(admin, `3, 'maybe'`)).error));
check("a step number outside the list range is refused", /check constraint/.test((await save(admin, `0, 'done'`)).error));
check("a negative fee is refused", /check constraint/.test((await save(admin, `3, 'done', null, null, null, null, null, -5`)).error));
check("another project's file is refused", /file saved on this project/.test((await save(admin, `3, 'in_progress', null, null, null, null, '${elsewhere}'`)).error));
check("a client can read but not change", (await read(rep)).length === 1 && /cannot change permits/.test((await save(rep, `2, 'done'`)).error));
check("someone off the project reads nothing and changes nothing", (await read(sup, other)).length === 0 && /cannot change permits/.test((await save(sup, `1, 'done'`, other)).error));
check("the table itself is closed to the app", /permission denied/.test((await user(admin, `select * from public.permit_steps`)).error) && /permission denied/.test((await user(sup, `delete from public.permit_steps`)).error));
await db.exec("set role anon");
let anon = "";
try { await db.query(`select * from public.permit_steps_for('${project}')`); } catch (error) { anon = String(error.message); }
await db.exec("reset role");
check("a signed-out visitor cannot call it", /permission denied/.test(anon));
check("status changes are written to the activity log", (await db.query(`select count(*)::int n from public.activity_events where record_type = 'permit'`)).rows[0].n === 3);
await save(admin, `5, 'in_progress', null, null, null, null, '${mine}'`);
await as(admin);
await db.exec(`delete from public.documents where id = '${mine}'`);
check("deleting a file leaves the step", (await read(admin)).find((item) => item.step_no === 5)?.document_id === null);
await db.exec(readFileSync("supabase/migrations/0028_permit_steps.sql", "utf8"));
check("the migration can be run twice", (await read(admin)).length === 2);

const row_ = (step_no, state, due_on = null, fee_paid = null) => ({ step_no, state, due_on, fee_paid });
let sum = permitSummary([], "2026-12-16");
check("a new project is at step 1 of 17", sum.done === 0 && sum.total === 17 && sum.now.no === 1 && sum.late === 0);
sum = permitSummary([row_(1, "done", "2026-12-01"), row_(2, "not_needed", "2026-12-01"), row_(3, "not_started", "2026-12-15"), row_(4, "in_progress", "2026-12-16", "200.50"), row_(9, "done", null, 500)], "2026-12-16");
check("done, late, current step and fees add up", sum.done === 2 && sum.total === 16 && sum.late === 1 && sum.now.no === 4 && sum.fees === 700.5);
sum = permitSummary(permitSteps.map((item) => row_(item.no, "done")), "2026-12-16");
check("a finished process has no next step", sum.done === 17 && sum.now === null);
check("the step numbers are still 1 to 17", permitSteps.map((item) => item.no).join() === Array.from({ length: 17 }, (_, at) => at + 1).join());

console.log(`permit checks: ${passed} passed`);
