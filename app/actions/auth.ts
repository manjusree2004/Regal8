"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function signIn(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };

  const supabase = await createClient();
  if (!supabase) return { error: "Supabase is not connected yet." };

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "That email or password was not accepted." };
  redirect("/");
}

export async function updateSignIn(formData: FormData) {
  const supabase = await createClient();
  if (!supabase) redirect("/settings?error=Supabase%20is%20not%20connected.");
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) redirect("/login");

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email) redirect("/settings?error=Enter%20an%20email.");
  if (password && password.length < 8) redirect("/settings?error=Use%20a%20password%20of%20at%20least%208%20characters.");

  const changes: { email?: string; password?: string } = {};
  if (email !== (user.email ?? "").toLowerCase()) changes.email = email;
  if (password) changes.password = password;
  if (!changes.email && !changes.password) redirect("/settings?notice=account");

  const { error } = await supabase.auth.updateUser(changes);
  if (error) redirect(`/settings?error=${encodeURIComponent(error.message)}`);

  const notice = changes.email
    ? "Confirm the message sent to the new email. The password is updated now. After you confirm, sign in with the new email."
    : "Password updated. Sign in next time with this email and the new password.";
  redirect(`/settings?notice=${encodeURIComponent(notice)}`);
}

export async function signOut() {
  const supabase = await createClient();
  if (supabase) await supabase.auth.signOut();
  redirect("/login");
}
