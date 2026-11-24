import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
await db.exec(`
  create schema if not exists auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    raw_user_meta_data jsonb
  );
  create or replace function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
  create role authenticated;
  create role anon;
`);

await db.exec(readFileSync("supabase/migrations/0001_core.sql", "utf8"));
await db.exec(readFileSync("supabase/migrations/0002_materials.sql", "utf8"));
console.log("migrations applied");

const admin = "11111111-1111-1111-1111-111111111111";
const employee = "22222222-2222-2222-2222-222222222222";
const rep = "33333333-3333-3333-3333-333333333333";

await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${admin}', 'a@regal8.test', '{"full_name":"Owner"}')`);
await db.exec(`update public.profiles set role = 'admin', full_name = 'Owner' where id = '${admin}'`);
await db.exec(`create or replace function auth.uid() returns uuid language sql stable as $$ select '${admin}'::uuid $$`);
await db.exec(`insert into public.material_items (name, unit, unit_cost, minimum_qty, category, storage_location) values ('Cement', 'bag', 18, 10, 'Structure', 'Yard')`);
const item = (await db.query(`select id from public.material_items limit 1`)).rows[0].id;
await db.exec(`insert into public.clients (name) values ('Client')`);
const client = (await db.query(`select id from public.clients limit 1`)).rows[0].id;
await db.exec(`insert into public.projects (name, client_id, code) values ('House', '${client}', '')`);
const project = (await db.query(`select id from public.projects limit 1`)).rows[0].id;
await db.exec(`insert into public.material_transactions (material_item_id, kind, quantity, unit_cost, txn_date) values ('${item}', 'receipt', 20, 18, current_date)`);

let blocked = false;
try {
  await db.exec(`insert into public.material_transactions (material_item_id, project_id, kind, quantity, txn_date) values ('${item}', '${project}', 'issue', 25, current_date)`);
} catch (error) {
  blocked = String(error.message).includes("Not enough stock");
  console.log("over-issue blocked:", blocked);
}
if (!blocked) throw new Error("issue above stock was saved");

await db.exec(`insert into public.material_transactions (material_item_id, project_id, kind, quantity, txn_date) values ('${item}', '${project}', 'issue', 4, current_date)`);
const stock = (await db.query(`select available_qty::float from public.material_stock`)).rows[0];
console.log("stock after issue", stock);
if (Number(stock.available_qty) !== 16) throw new Error(`expected 16, got ${stock.available_qty}`);

await db.exec(`insert into auth.users (id, email) values ('${employee}', 'e@regal8.test')`);
await db.exec(`create or replace function auth.uid() returns uuid language sql stable as $$ select '${employee}'::uuid $$`);
const employeeView = (await db.query(`select unit_cost, supplier_name from public.material_stock`)).rows[0];
console.log("employee costs", employeeView);
if (employeeView.unit_cost !== null) throw new Error("employee can see unit cost");

await db.exec(`create or replace function auth.uid() returns uuid language sql stable as $$ select '${admin}'::uuid $$`);
await db.exec(`insert into auth.users (id, email) values ('${rep}', 'c@regal8.test')`);
await db.exec(`update public.profiles set role = 'client_rep' where id = '${rep}'`);
await db.exec(`create or replace function auth.uid() returns uuid language sql stable as $$ select '${rep}'::uuid $$`);
const rows = (await db.query(`select count(*)::int as n from public.material_stock`)).rows[0].n;
console.log("client representative rows", rows);
if (rows !== 0) throw new Error("client representative can see stock");

console.log("material checks passed");
