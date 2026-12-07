"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { appOrigin } from "@/lib/origin";

function passwordBack(kind: "error" | "notice", message: string): never {
  redirect(`/settings?section=password&${kind}=${encodeURIComponent(message)}`);
}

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
  if (!supabase) passwordBack("error", "Supabase is not connected.");
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) redirect("/login");

  const email = String(formData.get("email") ?? user.email ?? "").trim().toLowerCase();
  const currentPassword = String(formData.get("currentPassword") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  if (!email) passwordBack("error", "Enter an email.");
  if (password.length < 8) passwordBack("error", "Use a password of at least 8 characters.");
  if (password !== confirmPassword) passwordBack("error", "The new password and the confirmation do not match.");
  if (!currentPassword) passwordBack("error", "Enter your current password to confirm the change.");
  const check = await supabase.auth.signInWithPassword({ email: user.email ?? email, password: currentPassword });
  if (check.error) passwordBack("error", "The current password was not accepted.");

  const { error } = await supabase.auth.updateUser({ password });
  if (error) passwordBack("error", error.message);
  passwordBack("notice", "Password updated. Sign in next time with this email and the new password.");
}

export async function requestPasswordReset() {
  const supabase = await createClient();
  if (!supabase) passwordBack("error", "Supabase is not connected.");
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email;
  if (!email) passwordBack("error", "This account has no email for a reset message.");
  const origin = await appOrigin();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: origin ? `${origin}/auth/accept` : undefined,
  });
  if (error) passwordBack("error", error.message);
  passwordBack("notice", "A reset message was sent to your email. Open it and set the new password from that link.");
}

export async function signOut() {
  const supabase = await createClient();
  if (supabase) await supabase.auth.signOut();
  redirect("/login");
}
