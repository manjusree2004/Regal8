import "server-only";

import { execFile } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import nodemailer from "nodemailer";

const execFileAsync = promisify(execFile);

const roleLabels: Record<string, string> = {
  admin: "Owner / Admin",
  supervisor: "Supervisor",
  employee: "Employee",
  client_rep: "Client representative",
};

export type MailConfig = {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
};

export function mailConfig(): MailConfig | null {
  const host = process.env.SMTP_HOST?.trim() ?? "";
  const user = process.env.SMTP_USER?.trim() ?? "";
  const pass = process.env.SMTP_PASS?.trim() ?? "";
  const port = Number(process.env.SMTP_PORT || 465);
  const from = process.env.SMTP_FROM?.trim() || user;
  if (!host || !user || !pass || !from || !Number.isFinite(port)) return null;
  return { host, port, user, pass, from };
}

function transport(config: MailConfig) {
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    auth: { user: config.user, pass: config.pass },
    // Never leave the admin on "Sending invitation...": give up after ~15 s and show the link.
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
}

export function mailError(message: string) {
  if (/invalid login|authentication|auth|535|username and password|application-specific/i.test(message)) {
    return "The mail login was refused. Gmail needs an app password from Google Account, Security, App passwords. The normal Gmail password will not send mail.";
  }
  if (/certificate|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|greeting|connect/i.test(message)) {
    return `This server could not reach the mail server. ${message}`;
  }
  return `The invitation was not emailed. ${message}`;
}

export async function checkMailLogin(config: MailConfig) {
  try {
    await transport(config).verify();
    return { error: null as string | null };
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "The mail server refused the login.";
    return { error: mailError(message) };
  }
}

export function invitationMessage(input: { name: string; email: string; role: string; link: string }) {
  const role = roleLabels[input.role] ?? "Member";
  const subject = "You have been invited to REGAL 8";
  const text = [
    `Hello ${input.name},`,
    "",
    `You have been invited to REGAL 8 as ${role}.`,
    "",
    "Open the link below. Set a new password, confirm it, and then you can use the application.",
    "",
    input.link,
    "",
    `This invitation is for ${input.email}.`,
  ].join("\n");
  const html = [
    `<p>Hello ${escapeHtml(input.name)},</p>`,
    `<p>You have been invited to <strong>REGAL 8</strong> as ${escapeHtml(role)}.</p>`,
    `<p>Open the link below. Set a new password, confirm it, and then you can use the application.</p>`,
    `<p><a href="${escapeHtml(input.link)}">${escapeHtml(input.link)}</a></p>`,
    `<p>This invitation is for ${escapeHtml(input.email)}.</p>`,
  ].join("");
  return { subject, text, html };
}

function appleString(value: string) {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r/g, "").replace(/\n/g, '" & return & "')}"`;
}

async function sendWithMailApp(input: { to: string; subject: string; text: string }) {
  const script = [
    'tell application "Mail"',
    `set msg to make new outgoing message with properties {subject:${appleString(input.subject)}, content:${appleString(input.text)}, visible:false}`,
    "tell msg",
    `make new to recipient at end of to recipients with properties {address:${appleString(input.to)}}`,
    "send",
    "end tell",
    "end tell",
  ].join("\n");
  await execFileAsync("osascript", ["-e", script], { timeout: 25000 });
}

// Whether this server can email an invitation at all: SMTP settings are present, or the app is
// running on the studio Mac, where it can hand the message to the Mail app. The live site on
// Vercel (Linux, no SMTP settings) can do neither; there the admin shares the link instead.
export function invitationMailerAvailable() {
  return Boolean(mailConfig()) || (process.platform === "darwin" && !process.env.VERCEL);
}

export async function sendInvitationEmail(input: { to: string; name: string; role: string; link: string }) {
  const message = invitationMessage({ name: input.name, email: input.to, role: input.role, link: input.link });
  const config = mailConfig();
  if (config) {
    try {
      await transport(config).sendMail({
        from: `REGAL 8 <${config.from}>`,
        to: input.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });
      return { error: null as string | null };
    } catch (caught) {
      const messageText = caught instanceof Error ? caught.message : "The mail server refused the message.";
      return { error: mailError(messageText) };
    }
  }
  if (!invitationMailerAvailable()) return { error: "No outgoing mail is set up on this server." };
  try {
    await sendWithMailApp({ to: input.to, subject: message.subject, text: message.text });
    return { error: null as string | null };
  } catch (caught) {
    const messageText = caught instanceof Error ? caught.message : "Mail did not send.";
    return { error: `The phone link was not emailed. If the Mac asks to control Mail, allow it, then press Send invitation again. ${messageText}` };
  }
}

export async function saveMailConfig(config: MailConfig) {
  const file = path.join(process.cwd(), ".env.local");
  let text = "";
  try {
    text = await readFile(file, "utf8");
  } catch {
    text = "";
  }
  const values: Record<string, string> = {
    SMTP_HOST: config.host,
    SMTP_PORT: String(config.port),
    SMTP_USER: config.user,
    SMTP_PASS: config.pass,
    SMTP_FROM: config.from,
  };
  const seen = new Set<string>();
  const next = text.split("\n").map((line) => {
    const key = line.slice(0, line.indexOf("="));
    if (key && key in values) {
      seen.add(key);
      return `${key}=${values[key]}`;
    }
    return line;
  });
  for (const [key, value] of Object.entries(values)) {
    if (!seen.has(key)) next.push(`${key}=${value}`);
  }
  const body = next.join("\n").replace(/\n*$/, "\n");
  await writeFile(file, body);
  process.env.SMTP_HOST = config.host;
  process.env.SMTP_PORT = String(config.port);
  process.env.SMTP_USER = config.user;
  process.env.SMTP_PASS = config.pass;
  process.env.SMTP_FROM = config.from;
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
