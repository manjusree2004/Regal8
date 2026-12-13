"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

const statuses = new Set(["pending", "in_progress", "completed", "delayed"]);

function fail(path: string, message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(message)}`);
}

async function gate() {
  const session = await loadStudioSession();
  if (!session.configured || !session.signedIn) return { supabase: null, userId: null, error: "Sign in is required." };
  return { supabase: await createClient(), userId: session.userId, error: null };
}

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function dateOrNull(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

function statusOf(value: string) {
  return statuses.has(value) ? value : "pending";
}

function destination(back: string, formData: FormData) {
  const returnTo = text(formData, "returnTo");
  return returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : back;
}

function percentOf(value: string) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.min(100, Math.round(number)));
}

export async function saveWorkStage(formData: FormData) {
  const projectId = text(formData, "projectId");
  const back = destination(`/projects/${projectId}/stages`, formData);
  const { supabase, userId, error } = await gate();
  if (!supabase || error) fail(back, error ?? "Could not save.");
  const title = text(formData, "title");
  if (!title) fail(back, "A work stage needs a name.");
  const id = text(formData, "id");
  const row = {
    project_id: projectId,
    title,
    status: statusOf(text(formData, "status")),
    planned_days: text(formData, "plannedDays") ? Number(text(formData, "plannedDays")) : null,
    start_date: dateOrNull(text(formData, "startDate")),
    due_date: dateOrNull(text(formData, "dueDate")),
  };
  const result = id
    ? await supabase.from("work_stages").update({ ...row, updated_at: new Date().toISOString() }).eq("id", id)
    : await supabase.from("work_stages").insert({ ...row, created_by: userId });
  if (result.error) fail(back, result.error.message);
  revalidatePath("/tasks");
  revalidatePath(back);
  redirect(`${back}${back.includes("?") ? "&" : "?"}notice=saved`);
}

export async function saveActivity(formData: FormData) {
  const stageId = text(formData, "stageId");
  const back = destination(`/tasks/stages/${stageId}`, formData);
  const { supabase, userId, error } = await gate();
  if (!supabase || error) fail(back, error ?? "Could not save.");
  const title = text(formData, "title");
  if (!title) fail(back, "An activity needs a name.");
  const id = text(formData, "id");
  const row = {
    stage_id: stageId,
    title,
    assignee_id: text(formData, "assigneeId") || null,
    status: statusOf(text(formData, "status")),
    completion_percent: percentOf(text(formData, "completion")),
    planned_days: text(formData, "plannedDays") ? Number(text(formData, "plannedDays")) : null,
    start_date: dateOrNull(text(formData, "startDate")),
    due_date: dateOrNull(text(formData, "dueDate")),
  };
  const result = id
    ? await supabase.from("work_activities").update({ ...row, updated_at: new Date().toISOString() }).eq("id", id)
    : await supabase.from("work_activities").insert({ ...row, created_by: userId });
  if (result.error) fail(back, result.error.message);
  revalidatePath(back);
  redirect(`${back}${back.includes("?") ? "&" : "?"}notice=saved`);
}

export async function saveDailyItem(formData: FormData) {
  const activityId = text(formData, "activityId");
  const back = `/tasks/activities/${activityId}`;
  const { supabase, userId, error } = await gate();
  if (!supabase || error) fail(back, error ?? "Could not save.");
  const title = text(formData, "title");
  if (!title) fail(back, "A daily work item needs a name.");
  const id = text(formData, "id");
  const row = {
    activity_id: activityId,
    title,
    assignee_id: text(formData, "assigneeId") || null,
    planned_date: dateOrNull(text(formData, "plannedDate")),
    due_date: dateOrNull(text(formData, "dueDate")),
    status: statusOf(text(formData, "status")),
    quantity: text(formData, "quantity") ? Number(text(formData, "quantity")) : null,
    unit: text(formData, "unit") || null,
    description: text(formData, "description") || null,
    progress_percent: percentOf(text(formData, "progress")),
    remarks: text(formData, "remarks") || null,
  };
  const result = id
    ? await supabase.from("daily_work_items").update({ ...row, updated_at: new Date().toISOString() }).eq("id", id)
    : await supabase.from("daily_work_items").insert({ ...row, created_by: userId });
  if (result.error) fail(back, result.error.message);
  revalidatePath(back);
  redirect(`${back}?notice=saved`);
}

export async function deleteWorkStage(formData: FormData) {
  const projectId = text(formData, "projectId");
  const back = `/projects/${projectId}/stages`;
  const { supabase, error } = await gate();
  if (!supabase || error) fail(back, error ?? "Could not delete.");
  const id = text(formData, "id");
  if (!id) fail(back, "Choose a work stage to delete.");
  const result = await supabase.from("work_stages").delete().eq("id", id);
  if (result.error) fail(back, result.error.message);
  revalidatePath("/tasks");
  revalidatePath(back);
  redirect(back);
}

export async function deleteActivity(formData: FormData) {
  const stageId = text(formData, "stageId");
  const back = `/tasks/stages/${stageId}`;
  const { supabase, error } = await gate();
  if (!supabase || error) fail(back, error ?? "Could not delete.");
  const id = text(formData, "id");
  if (!id) fail(back, "Choose an activity to delete.");
  const result = await supabase.from("work_activities").delete().eq("id", id);
  if (result.error) fail(back, result.error.message);
  revalidatePath(back);
  redirect(back);
}

export async function deleteDailyItem(formData: FormData) {
  const activityId = text(formData, "activityId");
  const back = `/tasks/activities/${activityId}`;
  const { supabase, error } = await gate();
  if (!supabase || error) fail(back, error ?? "Could not delete.");
  const id = text(formData, "id");
  if (!id) fail(back, "Choose a daily work item to delete.");
  const result = await supabase.from("daily_work_items").delete().eq("id", id);
  if (result.error) fail(back, result.error.message);
  revalidatePath(back);
  redirect(back);
}

export async function deleteSiteUpdate(formData: FormData) {
  const itemId = text(formData, "itemId");
  const back = `/tasks/items/${itemId}`;
  const { supabase, error } = await gate();
  if (!supabase || error) fail(back, error ?? "Could not delete.");
  const id = text(formData, "id");
  if (!id) fail(back, "Choose a site update to delete.");
  const result = await supabase.from("site_updates").delete().eq("id", id);
  if (result.error) fail(back, result.error.message);
  revalidatePath(back);
  redirect(back);
}

export async function saveSiteUpdate(formData: FormData) {
  const itemId = text(formData, "itemId");
  const activityId = text(formData, "activityId");
  const back = activityId ? `/tasks/activities/${activityId}?view=updates` : `/tasks/items/${itemId}`;
  const { supabase, userId, error } = await gate();
  if (!supabase || error) fail(back, error ?? "Could not save.");
  const title = text(formData, "title");
  if (!title) fail(back, "A site update needs a title.");
  const row = {
    item_id: itemId,
    update_date: dateOrNull(text(formData, "updateDate")) ?? new Date().toISOString().slice(0, 10),
    title,
    notes: text(formData, "notes") || null,
    workers_count: text(formData, "workers") ? Number(text(formData, "workers")) : null,
    work_hours: text(formData, "hours") ? Number(text(formData, "hours")) : null,
    created_by: userId,
  };
  const { error: insertError } = await supabase.from("site_updates").insert(row);
  if (insertError) fail(back, insertError.message);
  revalidatePath(back);
  redirect(`${back}${back.includes("?") ? "&" : "?"}notice=saved`);
}
