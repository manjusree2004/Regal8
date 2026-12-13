import Link from "@/components/intent-link";
import { redirect } from "next/navigation";
import { requestPasswordReset, signOut, updateSignIn } from "@/app/actions/auth";
import { NotificationSwitch } from "@/components/notification-switch";
import { SettingsBanner, SettingsHeading } from "@/components/settings-chrome";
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

  return (
    <section className="max-w-2xl">
      <SettingsHeading
        title={titles[section]}
        note={section === "list" ? "Choose an area. User, organisation, access, and application settings each open on their own page." : undefined}
      />
      <SettingsBanner notice={notice && notice !== "saved" ? notice : saved} error={formError} />
      {!session.signedIn ? <p className="mt-4 text-sm text-[#6f6b64]">Sign in to open settings.</p> : null}

      {session.signedIn && section === "list" ? (
        <div className="mt-5 space-y-4">
          {session.role === "admin" ? (
            <nav className="overflow-hidden rounded-[22px] border border-[#e6e1d8] bg-white" aria-label="Settings areas">
              <Group label="User management" />
              <Row href="/settings/users" title="User list" detail="Search, filter, and open a profile" />
              <Row href="/settings/users/new" title="Add user" detail="Invite someone and save their profile" />
              <Group label="Organisation" />
              <Row href="/settings/organisation/departments" title="Departments" detail="Add, rename, or deactivate a department" />
              <Row href="/settings/organisation/designations" title="Designations" detail="Add, rename, or deactivate a designation" />
              <Row href="/settings/organisation/reporting" title="Reporting structure" detail="Who each person reports to" />
              <Group label="Access" />
              <Row href="/settings/access" title="Access configuration" detail="Store future grants without changing today's rules" />
              <Row href="/settings/access/permissions" title="Permission structure" detail="Define module capabilities for later" />
              <Group label="Application" />
              <Row href="/settings/application" title="General settings" detail="Studio values and reusable configuration" />
              <Row href="/settings/application/history" title="Configuration history" detail="Who changed a setting, and when" />
            </nav>
          ) : (
            <nav className="overflow-hidden rounded-[22px] border border-[#e6e1d8] bg-white" aria-label="Settings areas">
              <Row href="/settings/application" title="General settings" detail="Studio name, currency, and hours" />
            </nav>
          )}
          <nav className="overflow-hidden rounded-[22px] border border-[#e6e1d8] bg-white" aria-label="My account">
            <Group label="My account" />
            <Row href="/settings?section=account" title="Account" detail={session.name ?? "Your details"} />
            <Row href="/settings?section=password" title="Set new password" detail="Current password, new password, or a reset email" />
            <Row href="/settings?section=notifications" title="Notifications" detail="Turn alerts on or off for this phone" />
          </nav>
        </div>
      ) : null}

      {session.signedIn && section === "account" ? (
        <div className="mt-5 flex min-h-[60vh] flex-col rounded-[22px] border border-[#e6e1d8] bg-white p-5">
          <dl className="space-y-4 text-sm">
            <Detail label="Name" value={session.name ?? "—"} />
            <Detail label="Role" value={session.roleLabel ?? "—"} />
            <Detail label="Email" value={accountEmail || "No email on this account"} extra={accountEmail ? (emailVerified ? "Verified" : "Not verified") : null} />
          </dl>
          <form action={signOut} className="mt-auto border-t border-[#f0ece6] pt-5">
            <button className="h-12 w-full rounded-full border border-[#e6e1d8] text-sm">Log out</button>
          </form>
        </div>
      ) : null}

      {session.signedIn && section === "password" ? (
        <div className="mt-5 space-y-4">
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
        <div className="mt-5">
          <NotificationSwitch />
        </div>
      ) : null}
    </section>
  );
}

function Group({ label }: { label: string }) {
  return <p className="border-b border-[#f0ece6] bg-[#fbf9f6] px-5 py-2 text-[10px] tracking-[0.16em] text-[#8a857c]">{label.toUpperCase()}</p>;
}

function Row({ href, title, detail }: { href: string; title: string; detail: string }) {
  return (
    <Link href={href} className="flex items-center justify-between gap-3 border-b border-[#f0ece6] px-5 py-4 transition-colors last:border-b-0 hover:bg-[#fbf9f6]">
      <span className="min-w-0">
        <span className="block text-sm font-medium">{title}</span>
        <span className="mt-0.5 block truncate text-xs text-[#8a857c]">{detail}</span>
      </span>
      <span aria-hidden="true" className="text-lg text-[#8a857c]">›</span>
    </Link>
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
