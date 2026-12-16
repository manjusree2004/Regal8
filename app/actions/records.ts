"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { notifyAssignee, notifyTaskStatus } from "@/lib/alerts";
import { encodeOwnerBooks, ownerBooksDescription } from "@/lib/finance-books";
import { assignProjectToActiveMembers } from "@/lib/project-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { forgetReports } from "@/lib/reports";
import { loadStudioSession } from "@/lib/studio";
import { acceptStudioOption } from "@/lib/studio-options";
import { studioToday } from "@/lib/today";

async function gate(adminOnly = false) {
  const session = await loadStudioSession();
  if (!session.configured) return { session, supabase: null, error: "Supabase is not connected. Nothing was saved." };
  if (!session.signedIn) return { session, supabase: null, error: "Sign in is required. Nothing was saved." };
  if (adminOnly && session.role !== "admin") return { session, supabase: null, error: "Only an admin can do that." };
  return { session, supabase: await createClient(), error: null };
}

async function buildingConfig(formData: FormData, current: string | null = null) {
  const choice = String(formData.get("building") ?? "").trim();
  const custom = String(formData.get("buildingCustom") ?? "").trim().slice(0, 80);
  if (!choice) return null;
  if (choice === "custom") return custom || null;
  if (current && choice.toLowerCase() === current.trim().toLowerCase()) return current;
  return (await acceptStudioOption("building_preset", choice)) ? choice : null;
}

const stageOrder = ["planning", "active", "on_hold", "completed"] as const;

const stageMoves: Record<string, string[]> = {
  planning: ["active", "on_hold"],
  active: ["completed", "on_hold"],
  on_hold: ["active"],
  completed: [],
  archived: [],
};

export async function moveProjectStage(projectId: string, next: string) {
  const { supabase, error } = await gate(true);
  if (error || !supabase) return { error: error ?? "Nothing was saved." };
  if (!projectId || !stageOrder.includes(next as (typeof stageOrder)[number])) {
    return { error: "Choose a saved project and a stage." };
  }
  const { data: current, error: readError } = await supabase.from("projects").select("status").eq("id", projectId).single();
  if (readError) return { error: readError.message };
  const from = String(current.status ?? "");
  if (from === next) {
    revalidatePath(`/projects/${projectId}`);
    revalidatePath("/projects");
    return { error: null };
  }
  if (!(stageMoves[from] ?? []).includes(next)) {
    return { error: "That stage change is not the next step for this project." };
  }
  const { error: updateError } = await supabase.from("projects").update({ status: next }).eq("id", projectId);
  if (updateError) return { error: updateError.message };
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/projects");
  return { error: null };
}

export async function setProjectCover(formData: FormData) {
  const { supabase, error } = await gate(true);
  if (error || !supabase) return { error };
  const projectId = String(formData.get("projectId") ?? "");
  const cover = String(formData.get("cover") ?? "");
  if (!projectId) return { error: "Choose a saved project." };
  if (cover && (!cover.startsWith("data:image/jpeg;base64,") || cover.length > 900_000)) {
    return { error: "Choose a smaller photo. Nothing was saved." };
  }
  const { error: updateError } = await supabase.from("projects").update({ cover_path: cover || null }).eq("id", projectId);
  if (updateError) return { error: updateError.message };
  redirect(`/projects/${projectId}`);
}

export async function deleteProject(formData: FormData) {
  const { supabase, error } = await gate(true);
  if (error || !supabase) return { error };
  const projectId = String(formData.get("projectId") ?? "");
  if (String(formData.get("confirm") ?? "") !== "delete") return { error: "Confirm the deletion. Nothing was removed." };
  // Deleting a project also erases everything saved under it (the database cascades), with no
  // undo. So a project that holds any work is never deleted: it is set to Completed or Archived
  // instead. Only an empty project (made by mistake) can be removed.
  const held: [string, string, string][] = [
    ["tasks", "task", "tasks"], ["attendance", "attendance line", "attendance lines"],
    ["daily_reports", "daily report", "daily reports"], ["expenses", "expense", "expenses"],
    ["client_receipts", "client receipt", "client receipts"], ["payment_requests", "payment request", "payment requests"],
    ["snags", "snag", "snags"], ["documents", "document", "documents"], ["work_progress", "progress update", "progress updates"],
  ];
  const counts = await Promise.all(
    held.map(([table]) => supabase.from(table).select("id", { count: "exact", head: true }).eq("project_id", projectId)),
  );
  if (counts.some((result) => result.error)) return { error: "The project's records could not be checked, so nothing was removed." };
  const found = held
    .map(([, one, many], index) => ({ count: counts[index].count ?? 0, one, many }))
    .map((item) => ({ count: item.count, label: item.count === 1 ? item.one : item.many }))
    .filter((item) => item.count > 0);
  if (found.length > 0) {
    return {
      error: `This project holds ${found.map((item) => `${item.count} ${item.label}`).join(", ")}. Deleting it would erase them, so nothing was removed. Set its stage to Completed or Archived instead.`,
    };
  }
  const { error: deleteError } = await supabase.from("projects").delete().eq("id", projectId);
  if (deleteError) return { error: "This project could not be deleted. It may still have materials tied to it." };
  redirect("/projects");
}

function readOptionalAmount(value: FormDataEntryValue | null) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const amount = Number(text);
  if (!Number.isFinite(amount) || amount < 0) return undefined;
  return Math.round(amount * 100) / 100;
}

export async function createProject(formData: FormData) {
  const { supabase, error } = await gate(true);
  if (error || !supabase) return { error };
  const name = String(formData.get("name") ?? "").trim();
  const client = String(formData.get("client") ?? "").trim();
  const budget = readOptionalAmount(formData.get("budget"));
  if (!name || !client) return { error: "Enter a project name and a client name." };
  if (budget === undefined) return { error: "Enter the budget as an amount of zero or more." };
  const { data: clientRow, error: clientError } = await supabase.from("clients").insert({ name: client }).select("id").single();
  if (clientError) return { error: clientError.message };
  const requested = String(formData.get("status") ?? "planning");
  const status = ["planning", "active", "on_hold", "completed"].includes(requested) ? requested : "planning";
  const building = await buildingConfig(formData);
  const { data: project, error: projectError } = await supabase
    .from("projects")
    .insert({
      name,
      client_id: clientRow.id,
      code: "",
      status,
      location: String(formData.get("location") ?? "").trim() || null,
      expected_completion: String(formData.get("deadline") ?? "") || null,
      building_config: building,
      budget,
    })
    .select("id")
    .single();
  if (projectError) {
    await supabase.from("clients").delete().eq("id", clientRow.id);
    if (projectError.message.includes("building_config")) {
      return { error: "Built-up area is not on the database yet. Run migration 0007, then create the project again. Nothing was kept." };
    }
    return { error: projectError.message };
  }
  await assignProjectToActiveMembers(supabase, project.id);
  redirect(`/projects/${project.id}`);
}

export async function createTask(formData: FormData) {
  const { session, supabase, error } = await gate();
  if (error || !supabase) return { error };
  if (session.role !== "admin" && session.role !== "supervisor") {
    return { error: "Your account cannot create tasks." };
  }
  const title = String(formData.get("title") ?? "").trim();
  const projectId = String(formData.get("projectId") ?? "");
  const assigneeId = String(formData.get("assigneeId") ?? "");
  const deadline = String(formData.get("deadline") ?? "");
  if (!title || !projectId) return { error: "Choose a project and enter a task name." };
  if (!deadline) return { error: "Choose a deadline for this task." };
  if (assigneeId) {
    const member = await supabase.from("project_members").select("user_id").eq("project_id", projectId).eq("user_id", assigneeId).maybeSingle();
    if (member.error) return { error: member.error.message };
    if (!member.data) return { error: "That person is not on the selected project. Nothing was saved." };
  }
  const { data: created, error: taskError } = await supabase
    .from("tasks")
    .insert({
      project_id: projectId,
      title,
      assignee_id: assigneeId || null,
      deadline,
      priority: String(formData.get("priority") ?? "medium"),
      created_by: session.userId,
    })
    .select("id, title, assignee_id")
    .single();
  if (taskError || !created) return { error: taskError?.message ?? "The task was not saved." };
  await notifyAssignee(created, session.userId);
  redirect(`/projects/${projectId}/tasks`);
}

export async function assignTask(formData: FormData) {
  const { session, supabase, error } = await gate();
  if (error || !supabase) return { error };
  if (session.role !== "admin" && session.role !== "supervisor") {
    return { error: "Your account cannot assign tasks." };
  }
  const taskId = String(formData.get("taskId") ?? "");
  const projectId = String(formData.get("projectId") ?? "");
  const assigneeId = String(formData.get("assigneeId") ?? "");
  const deadline = String(formData.get("deadline") ?? "");
  if (!taskId || !projectId) return { error: "Choose a saved task and a project." };
  if (!deadline) return { error: "Choose a deadline." };
  if (assigneeId) {
    const member = await supabase.from("project_members").select("user_id").eq("project_id", projectId).eq("user_id", assigneeId).maybeSingle();
    if (member.error) return { error: member.error.message };
    if (!member.data) return { error: "That person is not on the selected project. Nothing was saved." };
  }
  const { data: task, error: taskError } = await supabase
    .from("tasks")
    .update({
      project_id: projectId,
      assignee_id: assigneeId || null,
      deadline,
    })
    .eq("id", taskId)
    .select("id, title, assignee_id")
    .single();
  if (taskError || !task) return { error: taskError?.message ?? "The task was not updated." };
  await notifyAssignee(task, session.userId);
  redirect(`/tasks/${taskId}`);
}

export async function updateTask(formData: FormData) {
  const { session, supabase, error } = await gate();
  if (error || !supabase) return { error };
  const taskId = String(formData.get("taskId") ?? "");
  const status = String(formData.get("status") ?? "");
  const allowed = ["pending", "in_progress", "delayed", "completed"];
  if (!taskId || !allowed.includes(status)) return { error: "Choose a saved task and a status." };
  // Admins and supervisors can change any task; the person a task is assigned to can change
  // its status too (the database checks the same rule).
  const { data: current } = await supabase
    .from("tasks")
    .select("id, title, status, assignee_id, created_by")
    .eq("id", taskId)
    .maybeSingle();
  if (!current) return { error: "That task was not found." };
  const manages = session.role === "admin" || session.role === "supervisor";
  if (!manages && current.assignee_id !== session.userId) {
    return { error: "Only the person this task is assigned to, a supervisor, or an admin can change it." };
  }
  const patch: { status: string; completion_percent?: number } = { status };
  if (status === "completed") patch.completion_percent = 100;
  const { data, error: taskError } = await supabase
    .from("tasks")
    .update(patch)
    .eq("id", taskId)
    .select("project_id")
    .single();
  if (taskError) return { error: taskError.message };
  if (current.status !== status) {
    await notifyTaskStatus(current, status, { id: session.userId, name: session.name });
  }
  forgetReports();
  revalidatePath("/tasks");
  revalidatePath(`/tasks/${taskId}`);
  revalidatePath(`/projects/${data.project_id}`);
  // Stay on the page the status was changed from (the Tasks list or the project). Only a
  // path on this site is accepted, never another address.
  const returnTo = String(formData.get("returnTo") ?? "");
  const local = /^\/(?![/\\])[^\s\\]*$/.test(returnTo);
  redirect(local ? returnTo : `/projects/${data.project_id}?tab=tasks`);
}

export async function createExpense(formData: FormData) {
  const { supabase, error } = await gate();
  if (error || !supabase) return { error };
  const projectId = String(formData.get("projectId") ?? "");
  const amount = Number(formData.get("amount"));
  if (!projectId || !Number.isFinite(amount) || amount < 0) return { error: "Choose a project and enter an amount." };
  const proof = String(formData.get("proof") ?? "");
  let receiptPath: string | null = null;
  if (proof) {
    const image = proof.startsWith("data:image/jpeg") || proof.startsWith("data:image/png") || proof.startsWith("data:image/webp");
    if (!image || proof.length > 1_600_000) return { error: "This proof is heavier than the studio can hold." };
    receiptPath = proof;
  }
  const { error: expenseError } = await supabase.from("expenses").insert({
    project_id: projectId,
    expense_date: String(formData.get("date") ?? studioToday()),
    category: String(formData.get("category") ?? "miscellaneous"),
    amount_net: amount,
    description: String(formData.get("description") ?? "").trim() || null,
    receipt_path: receiptPath,
    vat_applicable: formData.get("vat") === "on",
    approval_status: "approved",
  }).select("id").single();
  if (expenseError) return { error: expenseError.message };
  forgetReports();
  revalidatePath("/finance");
  revalidatePath("/finance/transactions");
  revalidatePath(`/projects/${projectId}`);
  redirect(formData.get("back") === "project" ? `/projects/${projectId}?tab=finance` : "/finance#transactions");
}

export async function recordPayment(formData: FormData) {
  const { supabase, error } = await gate(true);
  if (error || !supabase) return { error };
  const projectId = String(formData.get("projectId") ?? "");
  const amount = Number(formData.get("amount"));
  if (!projectId || !Number.isFinite(amount) || amount < 0) return { error: "Choose a project and enter an amount." };
  const { data: project, error: projectError } = await supabase.from("projects").select("client_id").eq("id", projectId).single();
  if (projectError) return { error: projectError.message };
  const { error: receiptError } = await supabase.from("client_receipts").insert({
    project_id: projectId,
    client_id: project.client_id,
    received_on: String(formData.get("date") ?? studioToday()),
    amount_net: amount,
    method: String(formData.get("method") ?? "transfer"),
    reference: String(formData.get("reference") ?? "").trim() || null,
  });
  if (receiptError) return { error: receiptError.message };
  forgetReports();
  revalidatePath("/finance");
  revalidatePath("/finance/transactions");
  revalidatePath(`/projects/${projectId}`);
  redirect(formData.get("back") === "project" ? `/projects/${projectId}?tab=finance` : "/finance#transactions");
}

export async function saveProjectBooks(formData: FormData) {
  const { supabase, error } = await gate(true);
  if (error || !supabase) return { error: error ?? "Nothing was saved." };
  const projectId = String(formData.get("projectId") ?? "");
  const spent = Number(formData.get("spent"));
  const received = Number(formData.get("received"));
  const budget = readOptionalAmount(formData.get("budget"));
  if (!projectId || !Number.isFinite(spent) || spent < 0 || !Number.isFinite(received) || received < 0 || budget === undefined) {
    return { error: "Enter the budget, spend, and received as amounts of zero or more." };
  }
  const receiptRef = encodeOwnerBooks(Math.round(spent * 100) / 100, Math.round(received * 100) / 100);
  const { data: existing, error: readError } = await supabase
    .from("expenses")
    .select("id")
    .eq("project_id", projectId)
    .eq("description", ownerBooksDescription)
    .is("daily_report_id", null);
  if (readError) return { error: readError.message };
  const today = studioToday();
  if (existing && existing.length > 0) {
    const { error: updateError } = await supabase
      .from("expenses")
      .update({
        amount_net: 0,
        vat_applicable: false,
        receipt_ref: receiptRef,
        expense_date: today,
        approval_status: "approved",
        category: "miscellaneous",
      })
      .in("id", existing.map((row) => row.id));
    if (updateError) return { error: updateError.message };
  } else {
    const { error: insertError } = await supabase.from("expenses").insert({
      project_id: projectId,
      expense_date: today,
      category: "miscellaneous",
      amount_net: 0,
      vat_applicable: false,
      description: ownerBooksDescription,
      receipt_ref: receiptRef,
      approval_status: "approved",
    });
    if (insertError) return { error: insertError.message };
  }
  const { error: budgetError } = await supabase.from("projects").update({ budget }).eq("id", projectId);
  if (budgetError) return { error: budgetError.message };
  forgetReports();
  revalidatePath("/finance");
  revalidatePath(`/projects/${projectId}`);
  return { error: null };
}

const assignments = ["supervisor", "employee", "client_rep"] as const;

function memberFlags(assignment: string, seeCosts: boolean) {
  if (assignment === "supervisor") {
    return {
      can_view: true,
      can_edit: true,
      can_approve: true,
      can_view_wages: false,
      can_view_costs: seeCosts,
      can_update_tasks: true,
      can_view_own_attendance: true,
      can_upload: true,
    };
  }
  if (assignment === "employee") {
    return {
      can_view: true,
      can_edit: false,
      can_approve: false,
      can_view_wages: false,
      can_view_costs: seeCosts,
      can_update_tasks: true,
      can_view_own_attendance: true,
      can_upload: true,
    };
  }
  return {
    can_view: true,
    can_edit: false,
    can_approve: false,
    can_view_wages: false,
    can_view_costs: false,
    can_update_tasks: false,
    can_view_own_attendance: false,
    can_upload: false,
  };
}

export async function updateProjectDescription(formData: FormData) {
  const { supabase, error } = await gate(true);
  if (error || !supabase) return { error };
  const projectId = String(formData.get("projectId") ?? "");
  if (!projectId) return { error: "Choose a saved project." };
  const description = String(formData.get("description") ?? "").trim();
  const patch: { description: string | null; building_config?: string | null } = { description: description || null };
  if (formData.has("building")) {
    const existing = await supabase.from("projects").select("building_config").eq("id", projectId).maybeSingle();
    const current = existing.data && "building_config" in existing.data ? (existing.data.building_config as string | null) : null;
    patch.building_config = await buildingConfig(formData, current);
  }
  const { error: updateError } = await supabase.from("projects").update(patch).eq("id", projectId);
  if (updateError?.message.includes("building_config")) {
    const retry = await supabase.from("projects").update({ description: description || null }).eq("id", projectId);
    if (retry.error) return { error: retry.error.message };
    return { error: "The description was saved. Built-up area needs migration 0007 before it can be stored." };
  }
  if (updateError) return { error: updateError.message };
  redirect(`/projects/${projectId}`);
}

export async function assignProjectMember(formData: FormData) {
  const { supabase, error } = await gate(true);
  if (error || !supabase) return { error };
  const projectId = String(formData.get("projectId") ?? "");
  const userId = String(formData.get("userId") ?? "");
  const assignment = String(formData.get("assignment") ?? "");
  if (!projectId || !userId || !assignments.includes(assignment as (typeof assignments)[number])) {
    return { error: "Choose a person and a role on this project." };
  }
  const { error: insertError } = await supabase.from("project_members").insert({
    project_id: projectId,
    user_id: userId,
    assignment,
    ...memberFlags(assignment, assignment !== "client_rep" && formData.get("costs") === "on"),
    can_view_wages: assignment !== "client_rep" && formData.get("wages") === "on",
  });
  if (insertError) {
    return { error: insertError.code === "23505" ? "This person is already on the project." : insertError.message };
  }
  redirect(`/projects/${projectId}?tab=team`);
}

export async function removeProjectMember(formData: FormData) {
  const { supabase, error } = await gate(true);
  if (error || !supabase) return { error };
  const projectId = String(formData.get("projectId") ?? "");
  const memberId = String(formData.get("memberId") ?? "");
  if (formData.get("confirm") !== "remove") return { error: "Confirm before removing this person." };
  const { error: deleteError } = await supabase.from("project_members").delete().eq("id", memberId).eq("project_id", projectId);
  if (deleteError) return { error: deleteError.message };
  redirect(`/projects/${projectId}?tab=team`);
}

export async function saveProjectFile(formData: FormData) {
  const { supabase, error } = await gate(true);
  if (error || !supabase) return { error };
  const projectId = String(formData.get("projectId") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const fileName = String(formData.get("fileName") ?? "").trim() || title;
  const category = String(formData.get("category") ?? "");
  const file = String(formData.get("file") ?? "");
  const allowed = ["data:application/pdf", "data:image/jpeg", "data:image/png", "data:image/webp", "data:image/gif"];
  if (!projectId || !title || !(await acceptStudioOption("document_category", category))) {
    return { error: "Enter a name and choose a folder from General settings." };
  }
  if (!allowed.some((prefix) => file.startsWith(prefix)) || file.length > 3_800_000) {
    return { error: "This one is heavier than the studio can hold." };
  }
  const { data: auth } = await supabase.auth.getUser();
  const { data: document, error: documentError } = await supabase
    .from("documents")
    .insert({ project_id: projectId, category, title, current_path: file, created_by: auth.user?.id ?? null })
    .select("id")
    .single();
  if (documentError) return { error: documentError.message };
  const { error: versionError } = await supabase.from("document_versions").insert({
    document_id: document.id,
    version_number: 1,
    file_path: file,
    file_name: fileName,
    uploaded_by: auth.user?.id ?? null,
  });
  if (versionError) {
    await supabase.from("documents").delete().eq("id", document.id);
    return { error: versionError.message };
  }
  const back = String(formData.get("returnTo") ?? "");
  redirect(back === "/resources" ? "/resources" : `/projects/${projectId}?tab=files`);
}

export async function saveEquipment(formData: FormData) {
  const { supabase, error } = await gate();
  if (error || !supabase) return { error };
  const projectId = String(formData.get("projectId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const ownership = formData.get("ownership") === "rented" ? "rented" : "owned";
  if (!projectId || !name) return { error: "Choose a project and name the equipment." };
  const { data: auth } = await supabase.auth.getUser();
  const { error: insertError } = await supabase.from("equipment_items").insert({
    project_id: projectId,
    name,
    category: String(formData.get("category") ?? "").trim() || null,
    ownership,
    provider: String(formData.get("provider") ?? "").trim() || null,
    created_by: auth.user?.id ?? null,
  });
  if (insertError) return { error: insertError.message };
  redirect("/resources");
}

export async function removeProjectFile(formData: FormData) {
  const { supabase, error } = await gate(true);
  if (error || !supabase) return { error };
  const projectId = String(formData.get("projectId") ?? "");
  const fileId = String(formData.get("fileId") ?? "");
  if (formData.get("confirm") !== "remove") return { error: "Confirm before removing this file." };
  const { error: deleteError } = await supabase.from("documents").delete().eq("id", fileId).eq("project_id", projectId);
  if (deleteError) return { error: deleteError.message };
  revalidatePath("/resources");
  redirect(`/projects/${projectId}?tab=files`);
}
