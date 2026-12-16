"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { deliverPushes, notifyAssignee } from "@/lib/alerts";
import { createClient } from "@/lib/supabase/server";
import { forgetReports } from "@/lib/reports";
import { loadStudioSession } from "@/lib/studio";
import { acceptStudioOption } from "@/lib/studio-options";
import { studioToday } from "@/lib/today";

async function gate() {
  const session = await loadStudioSession();
  if (!session.configured || !session.signedIn) return { session, supabase: null, userId: null, error: "Sign in is required. Nothing was saved." };
  if (session.role === "client_rep") return { session, supabase: null, userId: null, error: "This account cannot change snags." };
  const supabase = await createClient();
  return { session, supabase, userId: session.userId, error: supabase ? null : "Supabase is not connected." };
}

function taskPriority(priority: string) {
  return priority === "critical" || priority === "high" ? "high" : priority === "low" ? "low" : "medium";
}

async function syncTask(supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>, taskId: string | null, status: string) {
  if (!taskId) return null;
  const patch = status === "resolved" || status === "closed"
    ? { status: "completed", completion_percent: 100 }
    : status === "rework_required" || status === "in_progress"
      ? { status: "in_progress", completion_percent: status === "rework_required" ? 50 : undefined }
      : null;
  if (!patch) return null;
  const { error } = await supabase.from("tasks").update(patch).eq("id", taskId);
  return error?.message ?? null;
}

export async function createSnag(formData: FormData) {
  const { session, supabase, userId, error } = await gate();
  if (error || !supabase || !userId) return { error };
  if (session.role !== "admin" && session.role !== "supervisor") return { error: "Your account cannot open a snag." };
  const projectId = String(formData.get("projectId") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const category = String(formData.get("category") ?? "");
  const priority = String(formData.get("priority") ?? "medium");
  const assigneeId = String(formData.get("assigneeId") ?? "") || null;
  if (!projectId || !title) return { error: "Enter a snag title." };
  if (category && !(await acceptStudioOption("snag_category", category))) return { error: "Choose a snag category from General settings." };
  if (!["low", "medium", "high", "critical"].includes(priority)) return { error: "Choose a priority." };

  const { data: snag, error: insertError } = await supabase
    .from("snags")
    .insert({
      project_id: projectId,
      code: "",
      title,
      description: String(formData.get("description") ?? "").trim() || null,
      location: String(formData.get("location") ?? "").trim() || null,
      category: category || null,
      priority,
      reported_on: String(formData.get("reportedOn") ?? "") || studioToday(),
      assignee_id: assigneeId,
      target_date: String(formData.get("targetDate") ?? "") || null,
      remarks: String(formData.get("remarks") ?? "").trim() || null,
      status: "reported",
    })
    .select("id, task_id")
    .single();
  if (insertError) {
    if (insertError.message.includes("snags") && insertError.message.includes("schema cache")) {
      return { error: "Snags are not on the database yet. Run migrations 0004, 0005, 0006, then 0007. Nothing was saved." };
    }
    return { error: insertError.message };
  }

  if (assigneeId && !snag.task_id) {
    const { data: task, error: taskError } = await supabase
      .from("tasks")
      .insert({
        project_id: projectId,
        title: `Snag: ${title}`,
        description: String(formData.get("description") ?? "").trim() || null,
        assignee_id: assigneeId,
        priority: taskPriority(priority),
        deadline: String(formData.get("targetDate") ?? "") || null,
        status: "pending",
      })
      .select("id")
      .single();
    if (!taskError && task) {
      await supabase.from("snags").update({ task_id: task.id }).eq("id", snag.id).is("task_id", null);
      await notifyAssignee({ id: task.id, title: `Snag: ${title}`, assignee_id: assigneeId }, userId);
    }
  }

  const fileNote = await storeSnagFiles(supabase, snag.id, userId, formData.getAll("files"), "reference");
  forgetReports();
  revalidatePath(`/projects/${projectId}`);
  await deliverPushes();
  if (fileNote) return { error: `The snag was saved, but a file was not: ${fileNote}` };
  redirect(`/projects/${projectId}/snags/${snag.id}`);
}

export async function updateSnagStatus(formData: FormData) {
  const { supabase, error } = await gate();
  if (error || !supabase) return { error };
  const id = String(formData.get("id") ?? "");
  const projectId = String(formData.get("projectId") ?? "");
  const status = String(formData.get("status") ?? "");
  const remarks = String(formData.get("remarks") ?? "").trim();
  if (!id || !status) return { error: "Choose a snag and a status." };
  const { data: current, error: readError } = await supabase.from("snags").select("task_id, project_id").eq("id", id).single();
  if (readError) return { error: readError.message };
  const { error: updateError } = await supabase.from("snags").update({ status, remarks: remarks || null }).eq("id", id);
  if (updateError) return { error: updateError.message };
  const taskError = await syncTask(supabase, current.task_id, status);
  forgetReports();
  revalidatePath(`/projects/${projectId || current.project_id}`);
  revalidatePath(`/projects/${projectId || current.project_id}/snags/${id}`);
  await deliverPushes();
  if (taskError) return { error: `The snag was updated. The linked task could not be updated: ${taskError}` };
  return { error: null };
}

export async function addSnagComment(formData: FormData) {
  const { supabase, userId, error } = await gate();
  if (error || !supabase || !userId) return { error };
  const id = String(formData.get("id") ?? "");
  const projectId = String(formData.get("projectId") ?? "");
  const body = String(formData.get("body") ?? "").trim();
  if (!id || !body) return { error: "Write a comment." };
  const { error: insertError } = await supabase.from("snag_comments").insert({ snag_id: id, body, created_by: userId });
  if (insertError) return { error: insertError.message };
  revalidatePath(`/projects/${projectId}/snags/${id}`);
  return { error: null };
}

export async function uploadSnagEvidence(formData: FormData) {
  const { supabase, userId, error } = await gate();
  if (error || !supabase || !userId) return { error };
  const id = String(formData.get("id") ?? "");
  const projectId = String(formData.get("projectId") ?? "");
  const kind = String(formData.get("kind") ?? "rectification");
  if (!id || !["reference", "rectification", "document"].includes(kind)) return { error: "Choose a snag." };
  const fileNote = await storeSnagFiles(supabase, id, userId, formData.getAll("files"), kind);
  revalidatePath(`/projects/${projectId}/snags/${id}`);
  return { error: fileNote };
}

async function storeSnagFiles(
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>,
  snagId: string,
  userId: string,
  files: FormDataEntryValue[],
  kind: string,
) {
  for (const entry of files) {
    if (!(entry instanceof File) || entry.size === 0) continue;
    if (entry.size > 8_000_000) return "Each file must be under 8 MB.";
    const allowed = new Map([
      ["image/jpeg", "jpg"],
      ["image/png", "png"],
      ["image/webp", "webp"],
      ["application/pdf", "pdf"],
    ]);
    const extension = allowed.get(entry.type);
    if (!extension) return "Upload a JPEG, PNG, WebP, or PDF.";
    const path = `${snagId}/${crypto.randomUUID()}.${extension}`;
    const uploaded = await supabase.storage.from("snag-files").upload(path, new Uint8Array(await entry.arrayBuffer()), {
      contentType: entry.type,
      upsert: false,
    });
    if (uploaded.error) return uploaded.error.message;
    const { error } = await supabase.from("snag_files").insert({
      snag_id: snagId,
      file_path: path,
      file_name: entry.name,
      kind,
      uploaded_by: userId,
    });
    if (error) return error.message;
  }
  return null;
}
