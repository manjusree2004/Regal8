import { gzipSync } from "node:zlib";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { studioToday } from "@/lib/today";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

// Free nightly backup. The free Supabase plan keeps no backups, so every night Vercel calls
// this route (vercel.json "crons") and it copies every table, plus the sign-in list (emails
// and names, never passwords), into one gzip JSON file in the private "backups" bucket:
// backups/2026-12-05.json.gz. The last 30 nights are kept; older files are removed.
// It never sends the data back to the caller, and a night that already has a file is skipped,
// so calling this address by hand cannot read anything or fill the bucket.
// Files already uploaded (photos, PDFs) stay in their own buckets and are not copied here.
const tables = [
  "profiles", "clients", "projects", "project_members", "invitations", "company_settings",
  "tasks", "task_updates", "deadline_changes", "work_progress", "daily_reports",
  "work_stages", "work_activities", "daily_work_items", "site_updates",
  "attendance", "workers", "worker_projects", "worker_ids", "worker_faces", "face_challenges", "face_checks", "attendance_exceptions", "worker_identity_log",
  "material_items", "material_movements", "material_transactions", "suppliers",
  "purchases", "purchase_items", "price_history", "price_baselines", "price_baseline_items", "material_allocations",
  "equipment_items", "equipment_usage",
  "expenses", "client_receipts", "payment_requests", "payment_request_events",
  "snags", "snag_events", "snag_comments", "snag_files",
  "documents", "document_versions", "permit_steps", "record_revisions", "activity_events",
  "notifications", "push_subscriptions",
];
const KEEP_DAYS = 30;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false, error: "Not allowed." }, { status: 401 });
  }
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ ok: false, error: "Storage is not connected." }, { status: 500 });

  const day = studioToday();
  const name = `${day}.json.gz`;
  const existing = await admin.storage.from("backups").list("", { limit: 1000, sortBy: { column: "name", order: "asc" } });
  if (existing.error) return NextResponse.json({ ok: false, error: existing.error.message }, { status: 500 });
  if (existing.data.some((file) => file.name === name)) return NextResponse.json({ ok: true, skipped: name });

  const dump: Record<string, unknown> = { made_at: new Date().toISOString(), day };
  const counts: Record<string, number | string> = {};
  for (const table of tables) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += 1000) {
      const page = await admin.from(table).select("*").range(from, from + 999);
      if (page.error) {
        counts[table] = `error: ${page.error.message}`;
        break;
      }
      rows.push(...page.data);
      if (page.data.length < 1000) break;
    }
    dump[table] = rows;
    if (counts[table] === undefined) counts[table] = rows.length;
  }
  const users: unknown[] = [];
  for (let page = 1; ; page += 1) {
    const list = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (list.error) break;
    users.push(...list.data.users.map((user) => ({
      id: user.id,
      email: user.email,
      phone: user.phone,
      created_at: user.created_at,
      last_sign_in_at: user.last_sign_in_at,
      user_metadata: user.user_metadata,
    })));
    if (list.data.users.length < 1000) break;
  }
  dump.auth_users = users;
  counts.auth_users = users.length;
  dump.counts = counts;

  const body = gzipSync(Buffer.from(JSON.stringify(dump)));
  const saved = await admin.storage.from("backups").upload(name, body, { contentType: "application/gzip", upsert: false });
  if (saved.error) return NextResponse.json({ ok: false, error: saved.error.message }, { status: 500 });

  // Keep the newest KEEP_DAYS nightly files.
  const nightly = existing.data.map((file) => file.name).filter((file) => /^\d{4}-\d{2}-\d{2}\.json\.gz$/.test(file)).sort();
  const old = nightly.slice(0, Math.max(0, nightly.length + 1 - KEEP_DAYS));
  if (old.length) await admin.storage.from("backups").remove(old);

  return NextResponse.json({ ok: true, saved: name, kb: Math.round(body.length / 1024), removed: old.length });
}
