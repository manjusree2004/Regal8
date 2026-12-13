"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { addMember, requireStudioAdmin } from "@/app/actions/members";
import { isUuid } from "@/lib/settings-query";
import { createClient } from "@/lib/supabase/server";

type StudioClient = NonNullable<Awaited<ReturnType<typeof createClient>>>;

function friendly(message: string) {
  if (/profiles_employee_code_uidx/i.test(message)) return "That employee ID is already in use.";
  if (/departments_name_lower_idx/i.test(message)) return "That department name is already in use.";
  if (/designations_name_lower_idx/i.test(message)) return "That designation name is already in use.";
  if (/permission_definitions_module_capability/i.test(message)) return "That module and capability already exist.";
  if (/app_settings_key_uidx/i.test(message)) return "That setting key already exists.";
  if (/app_settings_secret_chk|app_settings_key_chk/i.test(message)) return "That setting key is not allowed.";
  if (/cannot report to themselves|reporting line would loop|reporting line is too long|last admin|Only an admin/i.test(message)) return message;
  if (/schema cache|does not exist|could not find/i.test(message)) {
    return "Run supabase/migrations/0017_foundation_settings.sql in the Supabase SQL editor, then try again.";
  }
  return message;
}

function fail(path: string, message: string): never {
  const join = path.includes("?") ? "&" : "?";
  redirect(`${path}${join}error=${encodeURIComponent(friendly(message))}`);
}

function safeSettingsPath(value: string, fallback: string) {
  if (!/^\/settings(?:\/[A-Za-z0-9/_-]+)?(?:\?[A-Za-z0-9=&%+._-]*)?$/.test(value)) return fallback;
  return value;
}

function refresh(userId?: string) {
  revalidatePath("/settings");
  revalidatePath("/settings/users");
  revalidatePath("/settings/organisation/departments");
  revalidatePath("/settings/organisation/designations");
  revalidatePath("/settings/organisation/reporting");
  revalidatePath("/settings/access");
  revalidatePath("/settings/access/permissions");
  revalidatePath("/settings/application");
  revalidatePath("/settings/application/history");
  revalidatePath("/people");
  if (userId && isUuid(userId)) {
    revalidatePath(`/settings/users/${userId}`);
    revalidatePath(`/settings/users/${userId}/edit`);
    revalidatePath(`/people/${userId}`);
  }
}

function blank() {
  return { error: null as string | null, link: null as string | null, emailed: false, userId: null as string | null };
}

async function catalogueId(
  supabase: StudioClient,
  table: "departments" | "designations",
  raw: FormDataEntryValue | null,
  current: string | null,
) {
  const id = String(raw ?? "").trim();
  if (!id) return { id: null as string | null, error: null as string | null };
  if (!isUuid(id)) return { id: null, error: "Choose a valid record." };
  if (current && id === current) return { id, error: null };
  const { data, error } = await supabase.from(table).select("id, active").eq("id", id).maybeSingle();
  if (error) return { id: null, error: friendly(error.message) };
  if (!data || data.active === false) return { id: null, error: "Choose an active record." };
  return { id: data.id as string, error: null };
}

async function readOrg(
  supabase: StudioClient,
  formData: FormData,
  current: { userId: string | null; departmentId: string | null; designationId: string | null },
) {
  const employee = String(formData.get("employeeCode") ?? "").trim();
  if (employee && !/^[A-Za-z0-9][A-Za-z0-9./_-]{0,39}$/.test(employee)) {
    return { error: "Employee ID can use letters, numbers, and . / _ -.", employeeCode: null, phone: null, departmentId: null, designationId: null, reportsTo: null as string | null };
  }
  const phone = String(formData.get("phone") ?? "").trim();
  if (phone && !/^[0-9+().\-\s]{3,40}$/.test(phone)) {
    return { error: "Enter a contact number using digits and + ( ) . -.", employeeCode: null, phone: null, departmentId: null, designationId: null, reportsTo: null };
  }
  const department = await catalogueId(supabase, "departments", formData.get("departmentId"), current.departmentId);
  if (department.error) return { error: department.error, employeeCode: null, phone: null, departmentId: null, designationId: null, reportsTo: null };
  const designation = await catalogueId(supabase, "designations", formData.get("designationId"), current.designationId);
  if (designation.error) return { error: designation.error, employeeCode: null, phone: null, departmentId: null, designationId: null, reportsTo: null };
  const reportsTo = String(formData.get("reportsTo") ?? "").trim();
  if (reportsTo) {
    if (!isUuid(reportsTo)) return { error: "Choose a valid manager.", employeeCode: null, phone: null, departmentId: null, designationId: null, reportsTo: null };
    if (current.userId && reportsTo === current.userId) {
      return { error: "A person cannot report to themselves.", employeeCode: null, phone: null, departmentId: null, designationId: null, reportsTo: null };
    }
    const { data, error } = await supabase.from("profiles").select("id").eq("id", reportsTo).maybeSingle();
    if (error) return { error: friendly(error.message), employeeCode: null, phone: null, departmentId: null, designationId: null, reportsTo: null };
    if (!data) return { error: "Choose a person who already has an account.", employeeCode: null, phone: null, departmentId: null, designationId: null, reportsTo: null };
  }
  return {
    error: null as string | null,
    employeeCode: employee || null,
    phone: phone || null,
    departmentId: department.id,
    designationId: designation.id,
    reportsTo: reportsTo || null,
  };
}

export async function createManagedUser(formData: FormData) {
  const { session, supabase, admin, error } = await requireStudioAdmin();
  if (error || !supabase) return { ...blank(), error: error ?? "Only an admin can do that." };
  if (!admin || !session.userId) {
    return { ...blank(), error: "Account creation is not switched on. Add the server key in the hosting environment. No email was sent and no account was created." };
  }

  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const role = String(formData.get("role") ?? "").trim();
  if (name.length < 2 || name.length > 160) return { ...blank(), error: "Enter the person's full name." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return { ...blank(), error: "Enter a valid email." };

  const { data: roles, error: roleError } = await supabase.rpc("list_studio_roles");
  if (roleError) return { ...blank(), error: friendly(roleError.message) };
  const allowed = Array.isArray(roles) ? roles.filter((item): item is string => typeof item === "string") : [];
  if (!allowed.includes(role)) return { ...blank(), error: "Choose an account role that already exists." };

  const org = await readOrg(supabase, formData, { userId: null, departmentId: null, designationId: null });
  if (org.error) return { ...blank(), error: org.error };

  const invited = await addMember(formData);
  const link = invited && "link" in invited && typeof invited.link === "string" ? invited.link : null;
  const emailed = Boolean(invited && "emailed" in invited && invited.emailed);
  if (!invited || (invited.error && !link)) return { ...blank(), error: invited?.error ?? "The invitation was not created." };

  const { data: profile, error: readError } = await admin.from("profiles").select("id").ilike("email", email).maybeSingle();
  if (readError || !profile) return { error: friendly(readError?.message ?? "The profile was not created."), link, emailed, userId: null };

  const { error: updateError } = await admin.from("profiles").update({
    full_name: name,
    employee_code: org.employeeCode,
    phone: org.phone,
    department_id: org.departmentId,
    designation_id: org.designationId,
    reports_to: org.reportsTo,
    updated_by: session.userId,
  }).eq("id", profile.id);
  refresh(profile.id);
  if (updateError) return { error: friendly(updateError.message), link, emailed, userId: profile.id };
  return { error: invited.error, link, emailed, userId: profile.id };
}

export async function updateManagedUser(formData: FormData) {
  const userId = String(formData.get("userId") ?? "");
  const edit = isUuid(userId) ? `/settings/users/${userId}/edit` : "/settings/users";
  const { session, supabase, admin, error } = await requireStudioAdmin();
  if (error || !supabase || !session.userId) fail(edit, error ?? "Only an admin can do that.");

  if (!isUuid(userId)) fail("/settings/users", "Choose a person.");
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const status = String(formData.get("status") ?? "");
  if (name.length < 2 || name.length > 160) fail(edit, "Enter the person's full name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) fail(edit, "Enter a valid email.");
  if (status !== "active" && status !== "inactive") fail(edit, "Choose an account status.");
  const active = status === "active";
  if (session.userId === userId && !active) fail(edit, "You cannot deactivate the account you are signed in with.");

  const { data: current, error: readError } = await supabase
    .from("profiles")
    .select("id, email, active, department_id, designation_id")
    .eq("id", userId)
    .maybeSingle();
  if (readError) fail(edit, readError.message);
  if (!current) fail("/settings/users", "That person was not found.");

  const org = await readOrg(supabase, formData, {
    userId,
    departmentId: current.department_id,
    designationId: current.designation_id,
  });
  if (org.error) fail(edit, org.error);

  const currentEmail = String(current.email ?? "").toLowerCase();
  const emailChanged = email !== currentEmail;
  const statusChanged = active !== (current.active !== false);
  if ((emailChanged || statusChanged) && !admin) {
    fail(edit, "The server key is missing, so the email and account status were not changed.");
  }
  if (emailChanged && admin) {
    const { data: clash } = await admin.from("profiles").select("id").ilike("email", email).neq("id", userId).maybeSingle();
    if (clash) fail(edit, "That email already has an account.");
    const updated = await admin.auth.admin.updateUserById(userId, { email, email_confirm: true });
    if (updated.error) fail(edit, updated.error.message);
  }

  const { error: updateError } = await supabase.from("profiles").update({
    full_name: name,
    email,
    phone: org.phone,
    employee_code: org.employeeCode,
    department_id: org.departmentId,
    designation_id: org.designationId,
    active,
    updated_by: session.userId,
  }).eq("id", userId);
  if (updateError) {
    if (emailChanged && admin && currentEmail) {
      await admin.auth.admin.updateUserById(userId, { email: currentEmail, email_confirm: true });
    }
    fail(edit, updateError.message);
  }

  if (statusChanged && admin) {
    const ban = await admin.auth.admin.updateUserById(userId, { ban_duration: active ? "none" : "876000h" });
    if (ban.error) {
      refresh(userId);
      fail(`/settings/users/${userId}`, `The profile was saved, but sign-in was not updated. ${ban.error.message}`);
    }
  }

  refresh(userId);
  redirect(`/settings/users/${userId}?notice=saved`);
}

export async function setAccountStatus(formData: FormData) {
  const userId = String(formData.get("userId") ?? "");
  const back = safeSettingsPath(String(formData.get("back") ?? ""), "/settings/users");
  const { session, supabase, admin, error } = await requireStudioAdmin();
  if (error || !supabase || !session.userId) fail(back, error ?? "Only an admin can do that.");
  if (!isUuid(userId)) fail(back, "Choose a person.");
  if (!admin) fail(back, "The server key is missing, so the account status was not changed.");
  const status = String(formData.get("status") ?? "");
  if (status !== "active" && status !== "inactive") fail(back, "Choose an account status.");
  const active = status === "active";
  if (session.userId === userId && !active) fail(back, "You cannot deactivate the account you are signed in with.");

  const { error: updateError } = await supabase.from("profiles").update({ active, updated_by: session.userId }).eq("id", userId);
  if (updateError) fail(back, updateError.message);
  const ban = await admin.auth.admin.updateUserById(userId, { ban_duration: active ? "none" : "876000h" });
  refresh(userId);
  if (ban.error) fail(back, `The account status was saved, but sign-in was not updated. ${ban.error.message}`);
  redirect(`${back}${back.includes("?") ? "&" : "?"}notice=saved`);
}

async function saveCatalogue(table: "departments" | "designations", path: string, formData: FormData) {
  const { session, supabase, error } = await requireStudioAdmin();
  if (error || !supabase || !session.userId) fail(path, error ?? "Only an admin can do that.");
  const name = String(formData.get("name") ?? "").trim();
  if (!name || name.length > 80) fail(path, "Enter a name of up to 80 characters.");
  const id = String(formData.get("id") ?? "").trim();
  if (id && !isUuid(id)) fail(path, "That record was not found.");
  const payload = { name, active: formData.get("active") === "on", updated_by: session.userId };
  const result = id
    ? await supabase.from(table).update(payload).eq("id", id)
    : await supabase.from(table).insert({ ...payload, created_by: session.userId });
  if (result.error) fail(id ? `${path}?edit=${id}` : path, result.error.message);
  refresh();
  redirect(`${path}?notice=saved`);
}

export async function saveDepartment(formData: FormData) {
  await saveCatalogue("departments", "/settings/organisation/departments", formData);
}

export async function saveDesignation(formData: FormData) {
  await saveCatalogue("designations", "/settings/organisation/designations", formData);
}

export async function saveReportingLine(formData: FormData) {
  const path = "/settings/organisation/reporting";
  const { session, supabase, error } = await requireStudioAdmin();
  if (error || !supabase || !session.userId) fail(path, error ?? "Only an admin can do that.");
  const userId = String(formData.get("userId") ?? "");
  const reportsTo = String(formData.get("reportsTo") ?? "").trim();
  if (!isUuid(userId)) fail(path, "Choose a person.");
  if (reportsTo && !isUuid(reportsTo)) fail(path, "Choose a valid manager.");
  if (reportsTo === userId) fail(path, "A person cannot report to themselves.");
  if (reportsTo) {
    const { data, error: readError } = await supabase.from("profiles").select("id").eq("id", reportsTo).maybeSingle();
    if (readError) fail(path, readError.message);
    if (!data) fail(path, "Choose a person who already has an account.");
  }
  const { error: updateError } = await supabase.from("profiles").update({
    reports_to: reportsTo || null,
    updated_by: session.userId,
  }).eq("id", userId);
  if (updateError) fail(path, updateError.message);
  refresh(userId);
  redirect(`${path}?notice=saved`);
}

export async function savePermissionDefinition(formData: FormData) {
  const path = "/settings/access/permissions";
  const { session, supabase, error } = await requireStudioAdmin();
  if (error || !supabase || !session.userId) fail(path, error ?? "Only an admin can do that.");
  const id = String(formData.get("id") ?? "").trim();
  if (id && !isUuid(id)) fail(path, "That permission was not found.");
  const moduleKey = String(formData.get("moduleKey") ?? "").trim().toLowerCase();
  const capability = String(formData.get("capability") ?? "").trim();
  const label = String(formData.get("label") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  if (!/^[a-z][a-z0-9_]{1,40}$/.test(moduleKey)) fail(id ? `${path}?edit=${id}` : path, "Module key must start with a letter and use lowercase letters, numbers, or underscores.");
  const { data: capabilities, error: capabilityError } = await supabase.rpc("list_permission_capabilities");
  if (capabilityError) fail(path, capabilityError.message);
  const allowed = Array.isArray(capabilities) ? capabilities.filter((item): item is string => typeof item === "string") : [];
  if (!allowed.includes(capability)) fail(path, "Choose a capability from the list.");
  if (!label || label.length > 80) fail(path, "Enter a label of up to 80 characters.");
  if (description.length > 300) fail(path, "Description is too long.");
  const payload = {
    module_key: moduleKey,
    capability,
    label,
    description: description || null,
    active: formData.get("active") === "on",
    updated_by: session.userId,
  };
  const result = id
    ? await supabase.from("permission_definitions").update(payload).eq("id", id)
    : await supabase.from("permission_definitions").insert({ ...payload, created_by: session.userId });
  if (result.error) fail(id ? `${path}?edit=${id}` : path, result.error.message);
  refresh();
  redirect(`${path}?notice=saved`);
}

export async function saveRoleGrants(formData: FormData) {
  const { session, supabase, error } = await requireStudioAdmin();
  const role = String(formData.get("role") ?? "").trim();
  const path = `/settings/access?role=${encodeURIComponent(role)}`;
  if (error || !supabase || !session.userId) fail("/settings/access", error ?? "Only an admin can do that.");
  const { data: roles, error: roleError } = await supabase.rpc("list_studio_roles");
  if (roleError) fail("/settings/access", roleError.message);
  const allowed = Array.isArray(roles) ? roles.filter((item): item is string => typeof item === "string") : [];
  if (!allowed.includes(role)) fail("/settings/access", "Choose a role that already exists.");

  const requested = formData.getAll("permissionId").map(String).filter(isUuid);
  const { data: definitions, error: definitionError } = requested.length
    ? await supabase.from("permission_definitions").select("id").in("id", requested)
    : { data: [], error: null };
  if (definitionError) fail(path, definitionError.message);
  const want = new Set((definitions ?? []).map((row) => row.id as string));
  const { data: existing, error: existingError } = await supabase.from("role_permission_grants").select("permission_id").eq("role", role);
  if (existingError) fail(path, existingError.message);
  const have = new Set((existing ?? []).map((row) => row.permission_id as string));
  const remove = [...have].filter((id) => !want.has(id));
  const add = [...want].filter((id) => !have.has(id));
  if (remove.length) {
    const { error: deleteError } = await supabase.from("role_permission_grants").delete().eq("role", role).in("permission_id", remove);
    if (deleteError) fail(path, deleteError.message);
  }
  if (add.length) {
    const { error: insertError } = await supabase.from("role_permission_grants").insert(
      add.map((permissionId) => ({ role, permission_id: permissionId, granted: true, updated_by: session.userId })),
    );
    if (insertError) fail(path, insertError.message);
  }
  refresh();
  redirect(`${path}&notice=saved`);
}

function parseSettingValue(type: string, raw: string) {
  const value = raw.trim();
  if (!value) return { error: "Enter a value." };
  if (value.length > 4000) return { error: "Value is too long." };
  if (type === "text") return { value };
  if (type === "number") {
    if (!/^-?\d+(\.\d+)?$/.test(value)) return { error: "Enter a number." };
    return { value };
  }
  if (type === "boolean") {
    const normalised = value.toLowerCase();
    if (normalised !== "true" && normalised !== "false") return { error: "Enter true or false." };
    return { value: normalised };
  }
  if (type === "json") {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (parsed === null || typeof parsed !== "object") return { error: "Enter a JSON object or array." };
      return { value: JSON.stringify(parsed) };
    } catch {
      return { error: "Enter valid JSON." };
    }
  }
  return { error: "Choose a data type from the list." };
}

export async function saveAppSetting(formData: FormData) {
  const path = "/settings/application";
  const { session, supabase, error } = await requireStudioAdmin();
  if (error || !supabase || !session.userId) fail(path, error ?? "Only an admin can do that.");
  const id = String(formData.get("id") ?? "").trim();
  if (id && !isUuid(id)) fail(path, "That setting was not found.");
  const where = id ? `${path}?edit=${id}` : path;
  const settingKey = String(formData.get("settingKey") ?? "").trim().toLowerCase();
  const dataType = String(formData.get("dataType") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  if (!id) {
    if (!/^[a-z][a-z0-9_]{1,48}$/.test(settingKey)) fail(where, "Key must start with a letter and use lowercase letters, numbers, or underscores.");
    if (/(secret|password|passwd|token|api[_-]?key|service[_-]?role|credential)/i.test(settingKey)) {
      fail(where, "That key is not allowed in application settings.");
    }
  }
  const { data: types, error: typeError } = await supabase.rpc("list_setting_data_types");
  if (typeError) fail(path, typeError.message);
  const allowed = Array.isArray(types) ? types.filter((item): item is string => typeof item === "string") : [];
  if (!allowed.includes(dataType)) fail(where, "Choose a data type from the list.");
  if (description.length > 300) fail(where, "Description is too long.");
  const parsed = parseSettingValue(dataType, String(formData.get("settingValue") ?? ""));
  if ("error" in parsed && parsed.error) fail(where, parsed.error);
  const payload = {
    setting_value: "value" in parsed ? parsed.value : "",
    description: description || null,
    data_type: dataType,
    active: formData.get("active") === "on",
    updated_by: session.userId,
  };
  const result = id
    ? await supabase.from("app_settings").update(payload).eq("id", id)
    : await supabase.from("app_settings").insert({ ...payload, setting_key: settingKey, updated_by: session.userId });
  if (result.error) fail(where, result.error.message);
  refresh();
  redirect(`${path}?notice=saved`);
}
