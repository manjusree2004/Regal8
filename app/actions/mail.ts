"use server";

import { checkMailLogin, saveMailConfig, type MailConfig } from "@/lib/mail";
import { loadStudioSession } from "@/lib/studio";

export async function saveOutgoingMail(formData: FormData) {
  const session = await loadStudioSession();
  if (!session.signedIn || session.role !== "admin") return { error: "Only an admin can set outgoing mail." };

  if (process.env.VERCEL) {
    return {
      error:
        "On the live site, outgoing mail is set in Vercel, not here: Project, Settings, Environment Variables. Add SMTP_HOST=smtp.gmail.com, SMTP_PORT=465, SMTP_USER (the Gmail address), SMTP_PASS (a Gmail app password) and SMTP_FROM (the same Gmail address), then Redeploy.",
    };
  }
  const user = String(formData.get("smtpUser") ?? "").trim().toLowerCase();
  const pass = String(formData.get("smtpPass") ?? "").replaceAll(" ", "").trim();
  const host = String(formData.get("smtpHost") ?? "smtp.gmail.com").trim() || "smtp.gmail.com";
  const port = Number(String(formData.get("smtpPort") ?? "465").trim() || "465");
  if (!user.includes("@") || !pass) return { error: "Enter the Gmail address and the app password." };
  if (!Number.isFinite(port) || port < 1) return { error: "Enter a mail server port, usually 465." };

  const config: MailConfig = { host, port, user, pass, from: user };
  const checked = await checkMailLogin(config);
  if (checked.error) return { error: checked.error };
  await saveMailConfig(config);
  return { error: null };
}
