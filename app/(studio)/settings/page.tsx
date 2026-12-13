import { redirect } from "next/navigation";
import { requestPasswordReset, signOut, updateSignIn } from "@/app/actions/auth";
import { NotificationSwitch } from "@/components/notification-switch";
import { SettingsBanner, SettingsCrumb, SettingsHeading } from "@/components/settings-chrome";
import { SettingsHome } from "@/components/settings-home";
import { settingsNotice } from "@/lib/settings-notice";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

const sections = ["account", "password", "notifications"] as const;
type SettingsSection = (typeof sections)[number] | "list";

const titles: Record<SettingsSection, string> = {
  list: "Settings",
  account: "Account",
  password: "Set new password",
  notifications: "Notifications",
};

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string; section?: string }> }) {
  const { notice, error: formError, section: requested } = await searchParams;
  if (requested === "studio") redirect("/settings/application");
  const section: SettingsSection = sections.includes(requested as (typeof sections)[number]) ? requested as (typeof sections)[number] : "list";
  const session = await loadStudioSession();
  const supabase = session.signedIn ? await createClient() : null;
  const accountResult = supabase ? await supabase.auth.getUser() : null;
  const account = accountResult?.data.user ?? null;
  const accountEmail = account?.email ?? "";
  const emailVerified = Boolean(account?.email_confirmed_at);
  const saved = settingsNotice(notice);

  const accountTitle = section === "account" ? "Account settings" : titles[section];

  return (
    <section className="w-full min-w-0">
      {session.signedIn && section === "list" ? <SettingsHome admin={session.role === "admin"} /> : null}
      {session.signedIn && section !== "list" ? (
        <SettingsCrumb items={[{ href: "/settings", label: "Settings" }, { label: accountTitle }]} />
      ) : null}
      {session.signedIn && section !== "list" ? <SettingsHeading title={accountTitle} /> : null}
      <SettingsBanner notice={notice && notice !== "saved" ? notice : saved} error={formError} />
      {!session.signedIn ? (
        <>
          <SettingsHeading title="Settings" />
          <p className="mt-4 text-sm text-[#6f6b64]">Sign in to open settings.</p>
        </>
      ) : null}

      {session.signedIn && section === "account" ? (
        <div className="mt-5 w-full max-w-2xl rounded-[22px] border border-[#e6e1d8] bg-white p-5">
          <dl className="space-y-4 text-sm">
            <Detail label="Name" value={session.name ?? "—"} />
            <Detail label="Role" value={session.roleLabel ?? "—"} />
            <Detail label="Email" value={accountEmail || "No email on this account"} extra={accountEmail ? (emailVerified ? "Verified" : "Not verified") : null} />
          </dl>
          <form action={signOut} className="mt-8 border-t border-[#f0ece6] pt-5">
            <button className="h-12 w-full rounded-full border border-[#e6e1d8] text-sm">Log out</button>
          </form>
        </div>
      ) : null}

      {session.signedIn && section === "password" ? (
        <div className="mt-5 w-full max-w-2xl space-y-4">
          <form action={updateSignIn} className="space-y-4 rounded-[22px] border border-[#e6e1d8] bg-white p-5">
            <input type="hidden" name="email" value={accountEmail} />
            <Field label="Current password" name="currentPassword" type="password" autoComplete="current-password" />
            <Field label="New password" name="password" type="password" autoComplete="new-password" />
            <Field label="Confirm new password" name="confirmPassword" type="password" autoComplete="new-password" />
            <button className="h-11 w-full rounded-full bg-[#1c1c1a] text-sm text-white">Update password</button>
          </form>
          <form action={requestPasswordReset} className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
            <h2 className="text-lg font-semibold">Forgot password</h2>
            <p className="mt-2 text-sm leading-6 text-[#6f6b64]">A message goes to {accountEmail || "your email"}. Open it and set the new password from that link.</p>
            <button className="mt-4 h-11 w-full rounded-full border border-[#e6e1d8] text-sm" disabled={!accountEmail}>Email me a reset link</button>
          </form>
        </div>
      ) : null}

      {session.signedIn && section === "notifications" ? (
        <div className="mt-5 w-full max-w-2xl">
          <NotificationSwitch />
        </div>
      ) : null}
    </section>
  );
}

function Detail({ label, value, extra }: { label: string; value: string; extra?: string | null }) {
  return (
    <div>
      <dt className="text-xs text-[#8a857c]">{label}</dt>
      <dd className="mt-1 text-[#1c1c1a]">
        {value}
        {extra ? <span className="ml-2 rounded-full bg-[#e7f6ee] px-2 py-0.5 text-xs text-[#2f7d57]">{extra}</span> : null}
      </dd>
    </div>
  );
}

function Field({ label, name, type = "text", autoComplete }: { label: string; name: string; type?: string; autoComplete?: string }) {
  return (
    <label className="block text-sm text-[#6f6b64]">
      {label}
      <input name={name} type={type} autoComplete={autoComplete} required={type === "password"} className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]" />
    </label>
  );
}
