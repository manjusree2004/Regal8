// Back up or restore the REGAL 8 database from this computer.
//
//   node scripts/backup-restore.mjs backup
//       Copies every table into the private "backups" bucket now, as manual-<date>-<time>.json.gz
//       (the same format as the nightly file). Use it before any big change.
//   node scripts/backup-restore.mjs list
//       Lists the backup files in the bucket.
//   node scripts/backup-restore.mjs restore 2026-12-07.json.gz [--tables expenses,tasks] [--apply]
//       Compares a backup with the live database and shows, per table, how many rows the backup
//       would put back. Nothing is written without --apply. With --apply, rows from the backup are
//       written back by id (missing rows return, changed rows go back to the backup's version).
//       Rows added after the backup are left alone; nothing is ever deleted.
//       A local .json.gz path works too.
//
// Needs .env.local with NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (never committed).
// Sign-in passwords are not in any backup: a person whose account was removed must be invited again.
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith("#") && line.includes("="))
    .map((line) => {
      const index = line.indexOf("=");
      return [line.slice(0, index).trim(), line.slice(index + 1).trim().replace(/^"|"$/g, "")];
    }),
);
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// Parents before children, so links between tables resolve on restore.
const tables = [
  "company_settings", "profiles", "clients", "projects", "project_members", "invitations",
  "workers", "worker_projects", "suppliers", "material_items", "equipment_items",
  "tasks", "task_updates", "deadline_changes", "daily_reports", "work_progress",
  "worker_ids", "worker_faces", "face_challenges", "face_checks", "attendance_exceptions", "attendance", "worker_identity_log",
  "material_movements", "material_transactions", "equipment_usage",
  "expenses", "client_receipts", "payment_requests", "payment_request_events",
  "snags", "snag_events", "snag_comments", "snag_files",
  "documents", "document_versions", "permit_steps", "record_revisions", "activity_events",
  "notifications", "push_subscriptions",
];

async function readTable(table) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const page = await supabase.from(table).select("*").range(from, from + 999);
    if (page.error) throw new Error(`${table}: ${page.error.message}`);
    rows.push(...page.data);
    if (page.data.length < 1000) return rows;
  }
}

async function backup() {
  const dump = { made_at: new Date().toISOString(), day: new Date().toISOString().slice(0, 10) };
  const counts = {};
  for (const table of tables) {
    dump[table] = await readTable(table);
    counts[table] = dump[table].length;
  }
  const users = [];
  for (let page = 1; ; page += 1) {
    const list = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (list.error) throw new Error(`users: ${list.error.message}`);
    users.push(...list.data.users.map((user) => ({
      id: user.id, email: user.email, phone: user.phone, created_at: user.created_at,
      last_sign_in_at: user.last_sign_in_at, user_metadata: user.user_metadata,
    })));
    if (list.data.users.length < 1000) break;
  }
  dump.auth_users = users;
  counts.auth_users = users.length;
  dump.counts = counts;
  const stamp = dump.made_at.slice(0, 19).replace("T", "-").replaceAll(":", "");
  const name = `manual-${stamp}.json.gz`;
  const body = gzipSync(Buffer.from(JSON.stringify(dump)));
  const saved = await supabase.storage.from("backups").upload(name, body, { contentType: "application/gzip", upsert: false });
  if (saved.error) throw new Error(saved.error.message);
  const rows = Object.values(counts).reduce((sum, n) => sum + n, 0);
  console.log(`saved backups/${name}: ${tables.length} tables, ${rows} rows, ${Math.round(body.length / 1024)} KB`);
}

async function list() {
  const { data, error } = await supabase.storage.from("backups").list("", { limit: 1000, sortBy: { column: "name", order: "asc" } });
  if (error) throw new Error(error.message);
  for (const file of data) console.log(`${file.name}  ${file.metadata?.size ?? "?"} bytes`);
}

async function loadDump(name) {
  if (existsSync(name)) return JSON.parse(gunzipSync(readFileSync(name)).toString("utf8"));
  const { data, error } = await supabase.storage.from("backups").download(name);
  if (error) throw new Error(`${name}: ${error.message}`);
  return JSON.parse(gunzipSync(Buffer.from(await data.arrayBuffer())).toString("utf8"));
}

// Generated columns (worked-out totals) and columns that no longer exist cannot be written back.
// The database names them in its error; drop that column and try again.
function badColumn(message) {
  const match = message.match(/column "([^"]+)"/) || message.match(/find the '([^']+)' column/);
  return match ? match[1] : null;
}

async function writeRows(table, rows) {
  let data = rows;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    let failed = null;
    for (let i = 0; i < data.length; i += 500) {
      const { error } = await supabase.from(table).upsert(data.slice(i, i + 500));
      if (error) { failed = error; break; }
    }
    if (!failed) return null;
    const column = badColumn(failed.message);
    if (!column || !(column in (data[0] ?? {}))) return failed.message;
    data = data.map((row) => { const copy = { ...row }; delete copy[column]; return copy; });
  }
  return "too many columns could not be written";
}

async function restore(name, only, apply) {
  const dump = await loadDump(name);
  console.log(`backup ${name}: made ${dump.made_at}`);
  const chosen = only ? tables.filter((table) => only.includes(table)) : tables;
  const missingUsers = new Set();
  if (chosen.includes("profiles")) {
    const live = new Set();
    for (let page = 1; ; page += 1) {
      const result = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
      if (result.error) throw new Error(result.error.message);
      result.data.users.forEach((user) => live.add(user.id));
      if (result.data.users.length < 1000) break;
    }
    (dump.profiles ?? []).forEach((row) => { if (!live.has(row.id)) missingUsers.add(row.id); });
  }
  let pending = [];
  for (const table of chosen) {
    let rows = dump[table];
    if (!Array.isArray(rows)) { console.log(`  ${table.padEnd(24)} not in this backup`); continue; }
    if (table === "profiles") rows = rows.filter((row) => !missingUsers.has(row.id));
    const live = await readTable(table);
    const byId = new Map(live.map((row) => [row.id, JSON.stringify(row)]));
    const back = rows.filter((row) => row.id === undefined || byId.get(row.id) !== JSON.stringify(row));
    const missing = rows.filter((row) => row.id !== undefined && !byId.has(row.id)).length;
    console.log(`  ${table.padEnd(24)} backup ${String(rows.length).padStart(5)} | live ${String(live.length).padStart(5)} | missing ${String(missing).padStart(5)} | to write ${String(back.length).padStart(5)}`);
    if (apply && back.length > 0) pending.push([table, back]);
  }
  if (missingUsers.size > 0) console.log(`  ${missingUsers.size} profile(s) belong to sign-ins that no longer exist; invite those people again.`);
  if (!apply) { console.log("Dry run: nothing was written. Add --apply to write these rows back."); return; }
  // A row can point at a row in a later table; failed tables get a second and third pass.
  for (let pass = 1; pass <= 3 && pending.length > 0; pass += 1) {
    const next = [];
    for (const [table, rows] of pending) {
      const problem = await writeRows(table, rows);
      if (problem) next.push([table, rows, problem]);
      else console.log(`  wrote ${rows.length} row(s) back to ${table}`);
    }
    pending = next.map(([table, rows]) => [table, rows]);
    if (pass === 3) next.forEach(([table, , problem]) => console.log(`  NOT restored: ${table}: ${problem}`));
  }
  console.log(pending.length === 0 ? "Restore finished." : "Restore finished with problems (see above).");
}

const [command, target, ...rest] = process.argv.slice(2);
const flag = (name) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : null; };
try {
  if (command === "backup") await backup();
  else if (command === "list") await list();
  else if (command === "restore" && target) {
    await restore(target, flag("--tables")?.split(","), rest.includes("--apply"));
  } else {
    console.log(readFileSync(new URL(import.meta.url), "utf8").split("\n").filter((line) => line.startsWith("//")).join("\n"));
  }
} catch (error) {
  console.error(`Stopped: ${error.message}`);
  process.exit(1);
}
