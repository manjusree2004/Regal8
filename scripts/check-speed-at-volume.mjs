// Times the heavy views and row-security reads on an in-memory Postgres loaded with bulk data,
// as a real signed-in supervisor (RLS enforced through SET ROLE authenticated), and checks the
// answers do not change. Run: node scripts/check-speed-at-volume.mjs [upto-migration-number]
// e.g. "0020" = before the speed migration, default = every migration.
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const upto = process.argv[2] ?? "9999";
const db = new PGlite();
await db.exec(`
  create schema if not exists auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb, raw_app_meta_data jsonb);
  create table auth.who (id uuid);
  insert into auth.who values (null);
  create or replace function auth.uid() returns uuid language sql stable as $$ select id from auth.who $$;
  create or replace function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
  create role authenticated; create role anon; create role service_role;
  grant usage on schema auth to authenticated; grant select on auth.who to authenticated;
  create schema if not exists storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
  create or replace function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
  create publication supabase_realtime;
  -- Supabase's own default grants (the browser roles reach tables and functions; RLS decides rows).
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`);
for (const file of readdirSync("supabase/migrations").filter((name) => name.endsWith(".sql") && name.slice(0, 4) <= upto).sort()) {
  await db.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));
}
await db.exec(`grant usage on schema public to authenticated;`);

const owner = "11111111-1111-1111-1111-111111111111";
const sup = "22222222-2222-2222-2222-222222222222";
const other = "33333333-3333-3333-3333-333333333333";
await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${owner}', 'o@t', '{"full_name":"Owner"}'), ('${sup}', 's@t', '{"full_name":"Sup"}'), ('${other}', 'x@t', '{"full_name":"Other"}')`);
await db.exec(`update public.profiles set role = 'admin', active = true where id = '${owner}'; update public.profiles set role = 'supervisor', active = true where id in ('${sup}', '${other}')`);
await db.exec(`insert into public.clients (name) values ('C')`);
// Two projects: the supervisor is a member of A only, so RLS has to hide B.
await db.exec(`insert into public.projects (name, client_id, code, created_by) select n, (select id from public.clients limit 1), '', '${owner}' from (values ('A'), ('B')) v(n)`);
const [pa, pb] = (await db.query(`select id from public.projects order by name`)).rows.map((row) => row.id);
await db.exec(`insert into public.project_members (project_id, user_id, assignment, can_edit, can_view_costs, can_view_wages) values ('${pa}', '${sup}', 'supervisor', true, true, true), ('${pb}', '${other}', 'supervisor', true, false, false)`);
await db.exec(`
  insert into public.suppliers (name, active, created_by) select 'S' || g, true, '${owner}' from generate_series(1, 50) g;
  insert into public.material_items (project_id, name, category, unit, unit_cost, minimum_qty, created_by, active, supplier_id)
    select case when g % 3 = 0 then '${pb}'::uuid when g % 3 = 1 then '${pa}'::uuid else null end, 'Item ' || g, 'Cement', 'bag', 10 + g % 40, 5, '${owner}', true,
           (select id from public.suppliers order by name offset (g % 50) limit 1)
    from generate_series(1, 300) g;
  insert into public.material_transactions (material_item_id, kind, quantity, unit_cost, txn_date, reference, created_by)
    select i.id, 'receipt', 100, 12, date '2026-11-01' + (g % 30), 'r', '${owner}' from generate_series(1, 5) g cross join public.material_items i;
  insert into public.material_transactions (material_item_id, project_id, kind, quantity, txn_date, reference, created_by)
    select i.id, case when g % 2 = 0 then '${pa}'::uuid else '${pb}'::uuid end, 'issue', 3, date '2026-11-01' + (g % 30), 'i', '${owner}' from generate_series(1, 5) g cross join public.material_items i;
  insert into public.expenses (project_id, expense_date, category, amount_net, description, submitted_by, approval_status)
    select case when g % 2 = 0 then '${pa}'::uuid else '${pb}'::uuid end, date '2026-11-01' + (g % 30), 'fuel', 100 + g % 97, 'e', '${owner}', 'approved' from generate_series(1, 3000) g;
  insert into public.tasks (project_id, title, status, created_by) select case when g % 2 = 0 then '${pa}'::uuid else '${pb}'::uuid end, 'T' || g, 'pending', '${owner}' from generate_series(1, 500) g;
`);

// No ids in the answers (they are random), and every list is fully ordered by what it selects,
// so the digest is the same on any run when the answers are the same.
const reads = [
  ["material_stock", `select name, available_qty, unit_cost, supplier_name from public.material_stock order by name`],
  ["material_ledger top 300", `select txn_date, material_name, kind, quantity, unit_cost, amount, supplier_name, project_name from public.material_ledger order by txn_date desc, material_name, kind limit 300`],
  ["project_money_summary", `select p.name, s.material_cost, s.other_cost, s.cash_in from public.project_money_summary s join public.projects p on p.id = s.project_id order by p.name`],
  ["expenses (RLS)", `select expense_date, total from public.expenses order by expense_date, total`],
  ["material_transactions (RLS)", `select txn_date, kind, quantity from public.material_transactions order by txn_date, kind, quantity`],
  ["tasks (RLS)", `select title from public.tasks order by title`],
  ["attendance (RLS)", `select count(*)::int n from public.attendance`],
  ["expenses of B (RLS)", `select count(*)::int n from public.expenses where project_id = '${pb}'`],
];

const answers = {};
let totalMs = 0;
for (const [who, id] of [["owner", owner], ["supervisor", sup], ["no-costs", other]]) {
  await db.exec(`update auth.who set id = '${id}'`);
  for (const [name, sql] of reads) {
    await db.exec("set role authenticated");
    await db.query(sql); // warm
    const times = [];
    let rows = [];
    for (let k = 0; k < 3; k += 1) {
      const t0 = performance.now();
      rows = (await db.query(sql)).rows;
      times.push(performance.now() - t0);
    }
    await db.exec("reset role");
    const ms = times.sort((x, y) => x - y)[1];
    totalMs += ms;
    answers[`${who}:${name}`] = JSON.stringify(rows);
    console.log(`${who.padEnd(10)} ${name.padEnd(28)} ${String(Math.round(ms)).padStart(6)} ms  ${rows.length} rows`);
  }
}
// Projects page counts (0021): the database function must equal counting the rows each person
// could read before (the old page downloaded them and counted in JavaScript).
const hasCounts = (await db.query(`select 1 from pg_proc where proname = 'project_card_counts'`)).rows.length > 0;
if (hasCounts) {
  await db.exec(`insert into public.client_receipts (project_id, client_id, received_on, amount_net, method, reference) values ('${pa}', (select id from public.clients limit 1), '2026-11-02', 500, 'cash', 'r1')`);
  for (const [who, id] of [["owner", owner], ["supervisor", sup], ["no-costs", other]]) {
    await db.exec(`update auth.who set id = '${id}'`);
    await db.exec("set role authenticated");
    const fn = (await db.query(`select * from public.project_card_counts() order by project_id`)).rows;
    const old = (await db.query(`
      select p.id as project_id,
        (select count(*)::int from public.tasks t where t.project_id = p.id) tasks_total,
        (select count(*)::int from public.tasks t where t.project_id = p.id and t.status = 'completed') tasks_done,
        (select count(*)::int from public.material_ledger l where l.project_id = p.id and l.kind = 'issue') material_issues,
        (select count(*)::int from public.project_members m where m.project_id = p.id) people,
        (select count(*)::int from public.expenses e where e.project_id = p.id and coalesce(e.description, '') <> 'Owner books')
          + (select count(*)::int from public.client_receipts c where c.project_id = p.id) finance_rows
      from public.projects p order by p.id`)).rows;
    await db.exec("reset role");
    const same = JSON.stringify(fn) === JSON.stringify(old);
    console.log(`${who.padEnd(10)} project_card_counts ${same ? "matches" : "DIFFERS"} (${fn.map((r) => `${r.tasks_total}/${r.material_issues}/${r.people}/${r.finance_rows}`).join(", ")})`);
    if (!same) process.exitCode = 1;
  }
}
const digest = (await import("node:crypto")).createHash("sha256").update(JSON.stringify(answers)).digest("hex").slice(0, 16);
console.log(`total ${Math.round(totalMs)} ms   answers digest ${digest}`);
