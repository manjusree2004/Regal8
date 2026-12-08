import "server-only";

import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { sendNotification, setVapidDetails } from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanNoticeText } from "@/lib/notice-text";

type Subscription = {
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

type PhoneFile = {
  subscriptions: Subscription[];
  sent: string[];
};

const filePath = path.join(process.cwd(), ".data", "phone-alerts.json");

function vapid() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? "";
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() ?? "";
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey };
}

export function pushConfigured() {
  return vapid() !== null;
}

async function readPhoneFile(): Promise<PhoneFile> {
  try {
    const raw = await readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as PhoneFile;
    return {
      subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [],
      sent: Array.isArray(parsed.sent) ? parsed.sent : [],
    };
  } catch {
    return { subscriptions: [], sent: [] };
  }
}

async function writePhoneFile(file: PhoneFile) {
  try {
    await mkdir(path.dirname(filePath), { recursive: true });
    const sent = file.sent.slice(-500);
    await writeFile(filePath, JSON.stringify({ subscriptions: file.subscriptions, sent }));
  } catch {
    // A hosted server has no durable disk. Supabase keeps the subscriptions and sent marks.
  }
}

export async function saveSubscription(subscription: Subscription) {
  const admin = createAdminClient();
  if (admin) {
    const saved = await admin.from("push_subscriptions").upsert(
      {
        user_id: subscription.userId,
        endpoint: subscription.endpoint,
        p256dh: subscription.p256dh,
        auth: subscription.auth,
      },
      { onConflict: "endpoint" },
    );
    if (!saved.error) return { error: null as string | null };
  }

  const file = await readPhoneFile();
  const next = file.subscriptions.filter((row) => row.endpoint !== subscription.endpoint);
  next.push(subscription);
  await writePhoneFile({ ...file, subscriptions: next });
  return { error: null as string | null };
}

export async function removeSubscription(userId: string, endpoint: string) {
  const admin = createAdminClient();
  if (admin) {
    await admin.from("push_subscriptions").delete().eq("user_id", userId).eq("endpoint", endpoint);
  }
  const file = await readPhoneFile();
  await writePhoneFile({
    ...file,
    subscriptions: file.subscriptions.filter((row) => row.endpoint !== endpoint),
  });
}

async function subscriptionsFor(userIds: string[]) {
  const wanted = new Set(userIds);
  const rows: Subscription[] = [];
  const admin = createAdminClient();
  if (admin && userIds.length > 0) {
    const { data, error } = await admin
      .from("push_subscriptions")
      .select("user_id, endpoint, p256dh, auth")
      .in("user_id", userIds);
    if (!error && data) {
      for (const row of data) {
        rows.push({ userId: row.user_id, endpoint: row.endpoint, p256dh: row.p256dh, auth: row.auth });
      }
    }
  }
  const file = await readPhoneFile();
  for (const row of file.subscriptions) {
    if (wanted.has(row.userId) && !rows.some((saved) => saved.endpoint === row.endpoint)) rows.push(row);
  }
  return { rows, sent: new Set(file.sent) };
}

export async function notifyAssignee(
  task: { id: string; title: string; assignee_id: string | null },
  actorId: string | null,
) {
  const assignee = task.assignee_id;
  if (!assignee || assignee === actorId) {
    await deliverPushes();
    return;
  }
  const admin = createAdminClient();
  if (!admin) return;
  const link = `/tasks/${task.id}`;
  const legacy = await admin
    .from("notifications")
    .update({ link, title: "A task was assigned to you", body: task.title })
    .eq("user_id", assignee)
    .eq("dedupe_key", `task-${task.id}`)
    .select("id");
  if (!legacy.error && (legacy.data?.length ?? 0) > 0) {
    await deliverPushes();
    return;
  }
  const key = `task-assigned:${task.id}:${assignee}`;
  const found = await admin.from("notifications").select("id").eq("user_id", assignee).eq("dedupe_key", key).maybeSingle();
  if (!found.data) {
    await admin.from("notifications").insert({
      user_id: assignee,
      kind: "task",
      title: "A task was assigned to you",
      body: task.title,
      link,
      dedupe_key: key,
    });
  }
  await deliverPushes();
}

const statusWords: Record<string, string> = {
  pending: "Pending",
  in_progress: "In progress",
  delayed: "Delayed",
  completed: "Completed",
};

// When someone changes a task's status, the person who assigned it (the task's creator) hears
// about it in the bell and as a phone push: "Bharath finished a task". If an admin or
// supervisor changes a task assigned to someone else, that person hears about it too. Nobody
// is told about their own change.
export async function notifyTaskStatus(
  task: { id: string; title: string; created_by: string | null; assignee_id: string | null },
  status: string,
  actor: { id: string | null; name: string | null },
) {
  const admin = createAdminClient();
  if (!admin) return;
  const who = actor.name?.trim() || "Someone";
  const word = statusWords[status] ?? status;
  const title = status === "completed" ? `${who} finished a task` : `${who} moved a task to ${word}`;
  const recipients = new Set<string>();
  if (task.created_by && task.created_by !== actor.id) recipients.add(task.created_by);
  if (task.assignee_id && task.assignee_id !== actor.id) recipients.add(task.assignee_id);
  if (recipients.size === 0) return;
  const stamp = Date.now();
  await admin.from("notifications").insert(
    [...recipients].map((userId) => ({
      user_id: userId,
      kind: "task",
      title,
      body: task.title,
      link: `/tasks/${task.id}`,
      dedupe_key: `task-status:${task.id}:${status}:${stamp}`,
    })),
  );
  await deliverPushes();
}

function vapidSubject() {
  // Apple accepts this contact subject. A changing tunnel address does not.
  return "mailto:studio@regal8.app";
}

export async function deliverPushes(onlyUserId?: string) {
  const keys = vapid();
  const admin = createAdminClient();
  if (!keys || !admin) return;
  const since = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
  let query = admin
    .from("notifications")
    .select("id, user_id, title, body, link, pushed_at")
    .is("pushed_at", null)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(40);
  if (onlyUserId) query = query.eq("user_id", onlyUserId);
  const { data, error } = await query;
  const notices = error
    ? (
        await admin
          .from("notifications")
          .select("id, user_id, title, body, link")
          .gte("created_at", new Date(Date.now() - 3 * 60 * 1000).toISOString())
          .order("created_at", { ascending: false })
          .limit(40)
      ).data?.filter((notice) => !onlyUserId || notice.user_id === onlyUserId)
    : data;
  if (!notices || notices.length === 0) return;

  const { rows, sent } = await subscriptionsFor(notices.map((notice) => notice.user_id));
  if (rows.length === 0) return;
  setVapidDetails(vapidSubject(), keys.publicKey, keys.privateKey);

  let pending = notices.filter((notice) => {
    if (!error && "pushed_at" in notice && notice.pushed_at) return false;
    if (error && sent.has(notice.id)) return false;
    return rows.some((row) => row.userId === notice.user_id);
  });
  if (pending.length === 0) return;

  // Claim before sending. Two people acting at the same moment both ran this function, both
  // read the same unsent notices and both pushed them, so phones got the same alert twice.
  // The conditional update lets exactly one caller own each notice.
  const claimedAt = new Date().toISOString();
  if (!error) {
    const claim = await admin
      .from("notifications")
      .update({ pushed_at: claimedAt })
      .in("id", pending.map((notice) => notice.id))
      .is("pushed_at", null)
      .select("id");
    const mine = new Set((claim.data ?? []).map((row) => row.id));
    pending = pending.filter((notice) => mine.has(notice.id));
    if (pending.length === 0) return;
  }

  // Send in parallel; the person who triggered the alert is waiting on this.
  const outcomes = await Promise.all(pending.map(async (notice) => {
    const targets = rows.filter((row) => row.userId === notice.user_id);
    const results = await Promise.all(targets.map(async (target) => {
      try {
        await sendNotification(
          { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
          JSON.stringify({ title: cleanNoticeText(notice.title), body: cleanNoticeText(notice.body), link: notice.link, tag: notice.id }),
          { TTL: 60 * 60 * 24, urgency: "high" },
        );
        return "accepted" as const;
      } catch (caught) {
        const status = typeof caught === "object" && caught && "statusCode" in caught ? Number(caught.statusCode) : 0;
        if (status === 404 || status === 410) {
          await removeSubscription(target.userId, target.endpoint);
          return "gone" as const;
        }
        console.error("Push was not accepted", status || "network");
        return "failed" as const;
      }
    }));
    const delivered = results.includes("accepted") && !results.includes("failed");
    return { id: notice.id, delivered };
  }));

  const delivered = outcomes.filter((outcome) => outcome.delivered).map((outcome) => outcome.id);
  const retry = outcomes.filter((outcome) => !outcome.delivered).map((outcome) => outcome.id);
  if (!error && retry.length > 0) {
    // Not delivered: release the claim so the next alert run tries again.
    await admin.from("notifications").update({ pushed_at: null }).in("id", retry).eq("pushed_at", claimedAt);
  }
  if (delivered.length === 0) return;
  const file = await readPhoneFile();
  await writePhoneFile({ ...file, sent: [...file.sent, ...delivered] });
}
