"use server";

import { createHmac, timingSafeEqual } from "node:crypto";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { invitationMailerAvailable, sendInvitationEmail } from "@/lib/mail";
import { shareOrigin } from "@/lib/origin";
import { assignUserToEveryProject } from "@/lib/project-access";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

const roles = ["admin", "supervisor", "employee", "client_rep"] as const;
type Role = (typeof roles)[number];

async function adminGate() {
  const session = await loadStudioSession();
  if (!session.signedIn || session.role !== "admin") return { session, supabase: null, admin: null, error: "Only an admin can do that." };
  const admin = createAdminClient();
  const supabase = await createClient();
  if (!supabase) return { session, supabase: null, admin, error: "Supabase is not connected." };
  // These actions run with the server key, so check the role fresh from the database. The
  // session's copy is cached for up to a minute: an admin who was just removed or demoted
  // must not keep adding, promoting, or removing people in that minute.
  if (admin && session.userId) {
    const { data: fresh } = await admin.from("profiles").select("role, active").eq("id", session.userId).maybeSingle();
    if (!fresh || fresh.role !== "admin" || fresh.active === false) {
      return { session, supabase: null, admin: null, error: "Only an admin can do that." };
    }
  }
  return { session, supabase, admin, error: null };
}

export async function requireStudioAdmin() {
  return adminGate();
}

function roleOf(value: string): Role | null {
  return roles.includes(value as Role) ? (value as Role) : null;
}

async function userIdByEmail(admin: NonNullable<ReturnType<typeof createAdminClient>>, email: string) {
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error) return { id: null as string | null, error: error.message };
  return { id: data.users.find((user) => user.email?.toLowerCase() === email)?.id ?? null, error: null };
}

async function saveInvitation(
  admin: NonNullable<ReturnType<typeof createAdminClient>>,
  row: { email: string; full_name: string; role: Role; auth_user_id: string; invited_by: string | null; manual_link: string | null },
) {
  const { data: pending } = await admin
    .from("invitations")
    .select("id")
    .ilike("email", row.email)
    .eq("status", "pending")
    .limit(1);
  const values = {
    ...row,
    status: "pending" as const,
    expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  };
  if (pending?.[0]) return admin.from("invitations").update(values).eq("id", pending[0].id);
  return admin.from("invitations").insert(values);
}

function mailNote(message: string) {
  if (/rate limit/i.test(message)) {
    return "The invitation was not emailed. The mail service is pausing new messages for a short time. Press Send invitation again in a few minutes.";
  }
  return `The invitation was not emailed. ${message}`;
}

// Supabase's one-time code in an invite link stops working after about an hour (a Supabase
// setting; at most 24 h). So the link also carries the invited account's id and a signature
// made with the server key. If the code has run out when Continue is pressed, the accept page
// asks for a fresh one, which is given only while the invitation itself is still open
// (pending and within its 7 days). The signature cannot be made without the server key.
function inviteKey(userId: string) {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || "";
  return createHmac("sha256", secret).update(`invite:${userId}`).digest("base64url").slice(0, 32);
}

function phoneLink(origin: string, token: string, type: string, userId?: string | null) {
  const url = new URL("/auth/accept", origin);
  url.searchParams.set("token_hash", token);
  url.searchParams.set("type", type);
  if (userId) {
    url.searchParams.set("u", userId);
    url.searchParams.set("k", inviteKey(userId));
  }
  return url.toString();
}

export async function renewInvitationCode(userId: string, key: string) {
  const expired = "This invitation has expired or was already used. Ask an admin to press Resend on the People page.";
  const admin = createAdminClient();
  if (!admin || !/^[0-9a-f-]{36}$/.test(userId)) return { error: expired };
  const expected = Buffer.from(inviteKey(userId));
  const given = Buffer.from(String(key));
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { error: expired };
  const { data: invitation } = await admin
    .from("invitations")
    .select("id, expires_at")
    .eq("auth_user_id", userId)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!invitation || new Date(invitation.expires_at).getTime() < Date.now()) return { error: expired };
  const { data: account } = await admin.auth.admin.getUserById(userId);
  const email = account.user?.email;
  const origin = await shareOrigin();
  if (!email || !origin) return { error: expired };
  const fresh = await admin.auth.admin.generateLink({ type: "recovery", email, options: { redirectTo: `${origin}/auth/accept` } });
  const token = fresh.data?.properties?.hashed_token;
  if (fresh.error || !token) return { error: expired };
  return { error: null, token, type: fresh.data.properties.verification_type ?? "recovery" };
}

async function emailInvitation(
  admin: NonNullable<ReturnType<typeof createAdminClient>>,
  email: string,
  metadata: { full_name: string; invited_role: Role },
) {
  const origin = await shareOrigin();
  if (!origin || /localhost|127\.0\.0\.1/.test(origin)) {
    return { userId: null, link: null, error: "This computer has no network address a phone can open. Connect it to Wi-Fi, then send the invitation again." };
  }
  const redirectTo = `${origin}/auth/accept`;
  const invited = await admin.auth.admin.generateLink({
    type: "invite",
    email,
    options: { data: metadata, redirectTo },
  });
  let userId = invited.data?.user?.id ?? null;
  let token = invited.data?.properties?.hashed_token ?? "";
  let type = invited.data?.properties?.verification_type ?? "invite";
  if (!userId || !token) {
    const already = /already|registered|exists/i.test(invited.error?.message ?? "");
    if (!already) return { userId: null, link: null, error: mailNote(invited.error?.message ?? "The invitation was not created.") };
    const found = await userIdByEmail(admin, email);
    if (found.error || !found.id) return { userId: null, link: null, error: mailNote(found.error ?? invited.error?.message ?? "The invitation was not created.") };
    userId = found.id;
    await admin.auth.admin.updateUserById(found.id, { user_metadata: metadata });
    const recovery = await admin.auth.admin.generateLink({ type: "recovery", email, options: { redirectTo } });
    token = recovery.data?.properties?.hashed_token ?? "";
    type = recovery.data?.properties?.verification_type ?? "recovery";
    if (recovery.error || !token) return { userId, link: null, error: mailNote(recovery.error?.message ?? "The invitation was not created.") };
  }

  const link = phoneLink(origin, token, type, userId);
  // No way to send mail from here (the live site has no SMTP settings and is not a Mac): give
  // the link to the admin to share on WhatsApp. Before, this tried the Mac Mail app on Vercel
  // and failed with "spawn osascript ENOENT", leaving an account with no way to sign in.
  if (!invitationMailerAvailable()) return { userId, link, error: null as string | null };
  const sent = await sendInvitationEmail({ to: email, name: metadata.full_name, role: metadata.invited_role, link });
  // Emailed: still hand the link to the admin, in case the mail is slow, in spam, or a mail
  // scanner gets to it first. Whichever copy is opened first is the one that works.
  if (!sent.error) return { userId, link, emailed: true, error: null as string | null };

  const fallback = await admin.auth.admin.inviteUserByEmail(email, { data: metadata, redirectTo });
  if (fallback.error && !/already|registered|exists/i.test(fallback.error.message)) {
    const env = getSupabaseEnv();
    const anon = env ? createPlainClient(env.url, env.anonKey, { auth: { persistSession: false } }) : null;
    const reset = anon ? await anon.auth.resetPasswordForEmail(email, { redirectTo }) : { error: fallback.error };
    if (reset.error) return { userId, link, error: `${sent.error} Copy the link below and send it on WhatsApp instead.` };
  }
  return { userId, link, error: `${sent.error} Copy the link below and send it on WhatsApp instead.` };
}

export async function addMember(formData: FormData) {
  const { session, supabase, admin, error } = await adminGate();
  if (error || !supabase) return { error };
  if (!admin) return { error: "Account creation is not switched on. Add the server key in the hosting environment. No email was sent and no account was created." };

  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const role = roleOf(String(formData.get("role") ?? ""));
  if (!name || !email || !role) return { error: "Enter a name, an email, and a role." };

  const { data: existing } = await admin.from("profiles").select("id, active").ilike("email", email).maybeSingle();
  if (existing?.active) return { error: "That email already has an account." };

  const metadata = { full_name: name, invited_role: role };
  const issued = await emailInvitation(admin, email, metadata);
  if (!issued.userId) return { error: issued.error ?? "The invitation was not emailed." };

  const { error: profileError } = await admin.from("profiles").upsert({
    id: issued.userId,
    full_name: name,
    email,
    role,
    active: false,
  });
  if (profileError) return { error: profileError.message };

  const invitedBy = session.userId;
  const { error: invitationError } = await saveInvitation(admin, {
    email,
    full_name: name,
    role,
    auth_user_id: issued.userId,
    invited_by: invitedBy,
    manual_link: issued.link,
  });
  if (invitationError && !/invitations|schema cache/i.test(invitationError.message)) {
    return { error: invitationError.message };
  }
  revalidatePath("/people");
  if (issued.error) return { error: issued.error, link: issued.link };
  return { error: null, notice: "emailed" in issued && issued.emailed ? ("invited" as const) : ("link" as const), link: issued.link, emailed: "emailed" in issued && Boolean(issued.emailed) };
}

export async function resendInvitation(formData: FormData) {
  const { admin, error } = await adminGate();
  if (error) return { error };
  if (!admin) return { error: "The server key is missing, so the invitation could not be sent again." };
  const id = String(formData.get("id") ?? "");
  const { data: invitation, error: readError } = await admin.from("invitations").select("id, email, full_name, role, status").eq("id", id).single();
  if (readError || !invitation) return { error: readError?.message ?? "Invitation not found." };
  if (invitation.status === "accepted") return { error: "This invitation was already accepted." };
  if (invitation.status === "revoked") return { error: "This invitation was revoked. Send a new one." };

  const role = roleOf(String(invitation.role)) ?? "employee";
  const issued = await emailInvitation(admin, invitation.email, {
    full_name: invitation.full_name,
    invited_role: role,
  });
  if (!issued.userId) return { error: issued.error ?? "The invitation was not emailed." };
  const { error: updateError } = await admin.from("invitations").update({
    status: "pending",
    expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    manual_link: issued.link,
    auth_user_id: issued.userId,
  }).eq("id", id);
  if (updateError) return { error: updateError.message };
  revalidatePath("/people");
  if (issued.error) return { error: issued.error, link: issued.link };
  return { error: null, link: issued.link, emailed: "emailed" in issued && Boolean(issued.emailed) };
}

export async function revokeInvitation(formData: FormData) {
  const { admin, error } = await adminGate();
  if (error) return { error };
  if (!admin) return { error: "The server key is missing, so the invitation was not revoked." };
  const id = String(formData.get("id") ?? "");
  const { data: invitation, error: readError } = await admin.from("invitations").select("id, status, auth_user_id").eq("id", id).single();
  if (readError || !invitation) return { error: readError?.message ?? "Invitation not found." };
  if (invitation.status === "accepted") return { error: "An accepted account is not removed from here. Deactivate the member instead." };
  if (invitation.auth_user_id && invitation.status === "pending") {
    await admin.auth.admin.deleteUser(invitation.auth_user_id);
  }
  const { error: updateError } = await admin.from("invitations").update({
    status: "revoked",
    manual_link: null,
    auth_user_id: null,
  }).eq("id", id);
  if (updateError) return { error: updateError.message };
  redirect("/people?notice=revoked");
}

export async function deleteMember(userId: string) {
  const { session, admin, error } = await adminGate();
  if (error) return { error };
  if (!admin) return { error: "The server key is missing, so the member was not removed." };
  if (!userId) return { error: "Choose a member to remove." };
  if (session.userId === userId) return { error: "You cannot remove the account you are signed in with." };

  const { error: membershipError } = await admin.from("project_members").delete().eq("user_id", userId);
  if (membershipError) return { error: membershipError.message };
  await admin.from("invitations").update({ status: "revoked", auth_user_id: null }).eq("auth_user_id", userId);
  const closed = await admin.from("profiles").update({ active: false }).eq("id", userId);
  if (closed.error) return { error: closed.error.message };
  await admin.auth.admin.updateUserById(userId, { ban_duration: "876000h" });

  const deleted = await admin.auth.admin.deleteUser(userId);
  if (deleted.error) {
    revalidatePath("/people");
    revalidatePath(`/people/${userId}`);
    return { error: null };
  }
  revalidatePath("/people");
  return { error: null };
}

export async function restoreMember(userId: string) {
  const { admin, error } = await adminGate();
  if (error) return { error };
  if (!admin) return { error: "The server key is missing, so the member was not restored." };
  if (!userId) return { error: "Choose a member to restore." };
  const opened = await admin.from("profiles").update({ active: true }).eq("id", userId);
  if (opened.error) return { error: opened.error.message };
  const { data: person } = await admin.from("profiles").select("role").eq("id", userId).maybeSingle();
  if (person) await assignUserToEveryProject(admin, userId, person.role);
  await admin.auth.admin.updateUserById(userId, { ban_duration: "none" });
  revalidatePath("/people");
  revalidatePath(`/people/${userId}`);
  return { error: null };
}

export async function removeMemberProject(userId: string, projectId: string) {
  const { admin, error } = await adminGate();
  if (error) return { error };
  if (!admin) return { error: "The server key is missing, so the project was not removed." };
  if (!userId || !projectId) return { error: "Choose a member and a project." };
  const { error: deleteError } = await admin.from("project_members").delete().eq("user_id", userId).eq("project_id", projectId);
  if (deleteError) return { error: deleteError.message };
  revalidatePath(`/people/${userId}`);
  return { error: null };
}

export async function assignEveryProject(userId: string) {
  const { admin, error } = await adminGate();
  if (error) return { error };
  if (!admin) return { error: "The server key is missing, so the projects were not assigned." };
  const { data: person, error: readError } = await admin.from("profiles").select("role").eq("id", userId).maybeSingle();
  if (readError || !person) return { error: readError?.message ?? "Member not found." };
  const assigned = await assignUserToEveryProject(admin, userId, person.role);
  if (assigned.error) return { error: assigned.error };
  revalidatePath(`/people/${userId}`);
  return { error: null };
}

export async function updateMember(formData: FormData) {
  const { session, supabase, error } = await adminGate();
  if (error || !supabase) return { error };
  const userId = String(formData.get("userId") ?? "");
  const role = roleOf(String(formData.get("role") ?? ""));
  if (!userId || !role) return { error: "Choose a member and a role." };
  if (session.userId === userId && role !== "admin") {
    return { error: "Keep your own account as Owner / Admin, or ask another admin to change it." };
  }
  const { error: updateError } = await supabase
    .from("profiles")
    .update({ role, active: formData.get("active") === "on" })
    .eq("id", userId);
  if (updateError) return { error: updateError.message };
  revalidatePath(`/people/${userId}`);
  redirect(`/people/${userId}?notice=saved`);
  return { error: null };
}

const assignments = ["supervisor", "employee", "client_rep"] as const;

export async function assignMemberProject(formData: FormData) {
  const { supabase, error } = await adminGate();
  if (error || !supabase) return { error };
  const projectId = String(formData.get("projectId") ?? "");
  const userId = String(formData.get("userId") ?? "");
  const assignment = String(formData.get("assignment") ?? "");
  if (!projectId || !userId || !assignments.includes(assignment as (typeof assignments)[number])) {
    return { error: "Choose a project and a role on that project." };
  }
  const seeCosts = assignment !== "client_rep" && formData.get("costs") === "on";
  const seeWages = assignment !== "client_rep" && formData.get("wages") === "on";
  const flags = assignment === "supervisor"
    ? { can_view: true, can_edit: true, can_approve: true, can_view_wages: seeWages, can_view_costs: seeCosts, can_update_tasks: true, can_view_own_attendance: true, can_upload: true }
    : assignment === "employee"
      ? { can_view: true, can_edit: false, can_approve: false, can_view_wages: seeWages, can_view_costs: seeCosts, can_update_tasks: true, can_view_own_attendance: true, can_upload: true }
      : { can_view: true, can_edit: false, can_approve: false, can_view_wages: false, can_view_costs: false, can_update_tasks: false, can_view_own_attendance: false, can_upload: false };
  const { error: saveError } = await supabase.from("project_members").upsert({
    project_id: projectId,
    user_id: userId,
    assignment,
    ...flags,
  }, { onConflict: "project_id,user_id" });
  if (saveError) return { error: saveError.message };
  revalidatePath(`/people/${userId}`);
  redirect(`/people/${userId}?notice=project`);
}

export async function markInvitationAccepted() {
  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) return { error: "The invitation could not be accepted on this server." };
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  const email = user?.email?.toLowerCase() ?? "";
  if (!user || !email) return { error: "The invitation link did not sign this account in. Ask an admin to send it again." };

  const { data: invitation } = await admin
    .from("invitations")
    .select("id, role, full_name, expires_at, auth_user_id")
    .ilike("email", email)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  // Only a pending invitation that an admin made can set the role or switch an account on.
  // The role is never read from the account's own metadata: any signed-in person can edit
  // that, and this action runs with the server key. Without this check an employee, a removed
  // member, or a stranger who signed up could make themselves Owner / Admin (tested on the
  // live site on 3 Dec 2026). With no pending invitation (for example after a password
  // reset) the password is already saved and nothing else changes.
  if (!invitation) {
    revalidatePath("/people");
    return { error: null };
  }
  if (invitation.auth_user_id && invitation.auth_user_id !== user.id) {
    return { error: "This invitation belongs to a different account. Ask an admin to press Resend." };
  }
  if (invitation.expires_at && new Date(invitation.expires_at).getTime() < Date.now()) {
    return { error: "This invitation has expired. Ask an admin to press Resend on the People page." };
  }
  const role = roleOf(String(invitation.role)) ?? "employee";
  const name = String(invitation.full_name || email.split("@")[0]);
  const { error: profileError } = await admin.from("profiles").upsert({
    id: user.id,
    full_name: name,
    email,
    role,
    active: true,
  });
  if (profileError) return { error: profileError.message };
  const assigned = await assignUserToEveryProject(admin, user.id, role);
  if (assigned.error) return { error: assigned.error };
  const { error: invitationError } = await admin.from("invitations").update({
    status: "accepted",
    accepted_at: new Date().toISOString(),
    auth_user_id: user.id,
    manual_link: null,
  }).eq("id", invitation.id);
  if (invitationError) return { error: invitationError.message };
  revalidatePath("/people");
  return { error: null };
}
