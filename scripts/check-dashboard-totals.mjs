// Checks supabase/migrations/0015_dashboard_totals.sql on a local in-memory Postgres (PGlite):
// every migration applies in order, and dashboard_totals() returns the same totals the
// dashboard computes row by row. Run: node scripts/check-dashboard-totals.mjs
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
// Minimal stand-ins for what Supabase provides (auth, storage, realtime, roles).
await db.exec(`
  create schema if not exists auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb);
  create or replace function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
  create or replace function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
  create role authenticated; create role anon; create role service_role;
  create schema if not exists storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
  alter table storage.objects enable row level security;
  create or replace function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
  create publication supabase_realtime;
`);

const files = readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).sort();
for (const file of files) {
  try {
    await db.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));
  } catch (error) {
    throw new Error(`${file} failed: ${error.message}`);
  }
}
console.log(`applied ${files.length} migrations`);

const admin = "11111111-1111-1111-1111-111111111111";
const outsider = "44444444-4444-4444-4444-444444444444";
const as = (id) => db.exec(`create or replace function auth.uid() returns uuid language sql stable as $$ select '${id}'::uuid $$`);

await db.exec(`insert into auth.users (id, email) values ('${admin}', 'a@regal8.test'), ('${outsider}', 'o@regal8.test')`);
await db.exec(`update public.profiles set role = 'admin', active = true where id = '${admin}'`);
await as(admin);
await db.exec(`insert into public.clients (name) values ('Client')`);
const client = (await db.query(`select id from public.clients limit 1`)).rows[0].id;
await db.exec(`insert into public.projects (name, client_id, code) values ('A', '${client}', ''), ('B', '${client}', '')`);
const [pa, pb] = (await db.query(`select id from public.projects order by name`)).rows.map((r) => r.id);

const receiptCols = (await db.query(`select column_name, is_generated from information_schema.columns where table_schema='public' and table_name='client_receipts'`)).rows;
const expenseCols = (await db.query(`select column_name, is_generated from information_schema.columns where table_schema='public' and table_name='expenses'`)).rows;
const generated = (cols, name) => cols.find((c) => c.column_name === name)?.is_generated === "ALWAYS";

// Known amounts. "total" may be a generated column (net + VAT); write through amount_net then.
const receipts = [[pa, 1000], [pa, 250.5], [pb, 99.99]];
for (const [project, amount] of receipts) {
  if (generated(receiptCols, "total")) await db.exec(`insert into public.client_receipts (project_id, client_id, amount_net, received_on, method) values ('${project}', '${client}', ${amount}, current_date, 'cash')`);
  else await db.exec(`insert into public.client_receipts (project_id, client_id, amount_net, total, received_on, method) values ('${project}', '${client}', ${amount}, ${amount}, current_date, 'cash')`);
}
const expenses = [[pa, 12.5], [pb, 300]];
for (const [project, amount] of expenses) {
  if (generated(expenseCols, "total")) await db.exec(`insert into public.expenses (project_id, amount_net, expense_date, category) values ('${project}', ${amount}, current_date, 'fuel')`);
  else await db.exec(`insert into public.expenses (project_id, amount_net, total, expense_date, category) values ('${project}', ${amount}, ${amount}, current_date, 'fuel')`);
}
await db.exec(`insert into public.tasks (project_id, title, status) values ('${pa}', 'testing', 'pending')`);
const task = (await db.query(`select id from public.tasks limit 1`)).rows[0].id;
await db.exec(`update public.tasks set status = 'completed' where id = '${task}'`);
await db.exec(`update public.tasks set status = 'in_progress' where id = '${task}'`);
await db.exec(`update public.tasks set status = 'completed' where id = '${task}'`);

// What the dashboard computes from raw rows (lib/command.ts).
const rawReceipts = (await db.query(`select project_id, total::float8 as total from public.client_receipts`)).rows;
const rawExpenses = (await db.query(`select total::float8 as total from public.expenses`)).rows;
const rawUpdates = (await db.query(`select created_at from public.task_updates where status = 'completed'`)).rows;
const byProject = new Map();
for (const r of rawReceipts) byProject.set(r.project_id, (byProject.get(r.project_id) ?? 0) + Number(r.total));
const expectedExpenses = rawExpenses.reduce((s, r) => s + Number(r.total), 0);
const month = new Date().toISOString().slice(0, 7);
const expectedCompleted = rawUpdates.filter((r) => new Date(r.created_at).toISOString().slice(0, 7) === month).length;

const since = `${month}-01`;
const got = (await db.query(`select public.dashboard_totals('${since}') as t`)).rows[0].t;
const gotByProject = new Map(got.receipts_by_project.map((r) => [r.project_id, Number(r.total)]));
const near = (a, b) => Math.abs(a - b) < 0.005;

let failures = 0;
const check = (label, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`); if (!ok) failures++; };
check("receipts per project match", [...byProject].every(([id, v]) => near(gotByProject.get(id) ?? NaN, v)) && gotByProject.size === byProject.size,
  [...byProject].map(([id, v]) => `${v} vs ${gotByProject.get(id)}`).join("; "));
check("expenses total matches", near(Number(got.expenses_total), expectedExpenses), `${expectedExpenses} vs ${got.expenses_total}`);
const gotMonth = got.completed_by_month.find((m) => m.month === month)?.count ?? 0;
check("completed updates this month match", Number(gotMonth) === expectedCompleted && expectedCompleted === 2, `${expectedCompleted} vs ${gotMonth}`);

// Row-level security still applies: an active employee with no projects sees no money.
await db.exec(`update public.profiles set role = 'employee', active = true where id = '${outsider}'`);
await db.exec(`grant usage on schema public to authenticated; grant select on all tables in schema public to authenticated`);
await as(outsider);
await db.exec(`set role authenticated`);
const outsiderTotals = (await db.query(`select public.dashboard_totals('${since}') as t`)).rows[0].t;
await db.exec(`reset role`);
check("outsider sees no receipts", outsiderTotals.receipts_by_project.length === 0, JSON.stringify(outsiderTotals.receipts_by_project));
check("outsider sees no expenses", Number(outsiderTotals.expenses_total) === 0, String(outsiderTotals.expenses_total));

if (failures) { console.log(`${failures} check(s) failed`); process.exit(1); }
console.log("all checks passed");
