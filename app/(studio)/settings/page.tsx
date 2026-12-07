import Link from "@/components/intent-link";
import { requestPasswordReset, signOut, updateSignIn } from "@/app/actions/auth";
import { saveSettings } from "@/app/actions/settings";
import { NotificationSwitch } from "@/components/notification-switch";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

const sections = ["account", "password", "notifications", "studio"] as const;
type SettingsSection = (typeof sections)[number] | "list";

const titles: Record<SettingsSection, string> = {
  list: "Settings",
  account: "Account",
  password: "Set new password",
  notifications: "Notifications",
  studio: "Studio",
};

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string; section?: string }> }) {
  const { notice, error: formError, section: requested } = await searchParams;
  const section: SettingsSection = sections.includes(requested as (typeof sections)[number]) ? requested as (typeof sections)[number] : "list";
  const session = await loadStudioSession();
  const supabase = session.signedIn ? await createClient() : null;
  // Settings row and account details are independent: fetch them together.
  const [loaded, accountResult] = supabase
    ? await Promise.all([
      supabase.from("company_settings").select("studio_name, currency, vat_rate, standard_hours, ot_multiplier, allow_self_approval, material_categories").eq("id", 1).maybeSingle(),
      supabase.auth.getUser(),
    ])
    : [{ data: null, error: null }, null];
  const fallback = loaded.error && supabase
    ? await supabase.from("company_settings").select("studio_name, currency, vat_rate, standard_hours, ot_multiplier").eq("id", 1).maybeSingle()
    : null;
  const data = (loaded.data ?? fallback?.data ?? null) as {
    studio_name: string;
    currency: string;
    vat_rate: number;
    standard_hours: number;
    ot_multiplier: number;
    allow_self_approval?: boolean;
    material_categories?: string[];
  } | null;
  const account = accountResult?.data.user ?? null;
  const accountEmail = account?.email ?? "";
  const emailVerified = Boolean(account?.email_confirmed_at);
  const error = loaded.data ? null : fallback?.error ?? loaded.error;
  const categories = Array.isArray(data?.material_categories) ? data.material_categories.join("\n") : "";

  return (
    <section className="max-w-2xl">
      {section === "list" ? null : (
        <Link href="/settings" className="text-sm text-[#6f6b64] underline-offset-4 hover:underline">Settings</Link>
      )}
      <h1 className={`${section === "list" ? "" : "mt-3 "}text-[32px] font-semibold tracking-[-0.03em]`}>{titles[section]}</h1>
      {section === "list" ? <p className="mt-2 text-sm leading-6 text-[#6f6b64]">Choose one place. Account, password, notifications, and the studio sit apart.</p> : null}
      {notice && notice !== "saved" ? <p className="mt-4 rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#2f7d57]">{notice}</p> : null}
      {notice === "saved" ? <p className="mt-4 rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#2f7d57]">Studio settings saved.</p> : null}
      {formError ? <p className="mt-4 rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">{formError}</p> : null}
      {error ? <p className="mt-4 text-sm text-[#8a4032]">{error.message}</p> : null}
      {!session.signedIn ? <p className="mt-4 text-sm text-[#6f6b64]">Sign in to load studio settings.</p> : null}

      {session.signedIn && section === "list" ? (
        <nav className="mt-5 overflow-hidden rounded-[22px] border border-[#e6e1d8] bg-white" aria-label="Settings">
          <Row href="/settings?section=account" title="Account" detail={session.name ?? "Your details"} />
          <Row href="/settings?section=password" title="Set new password" detail="Current password, new password, or a reset email" />
          <Row href="/settings?section=notifications" title="Notifications" detail="Turn alerts on or off for this phone" />
          <Row href="/settings?section=studio" title="Studio" detail={data ? `${data.studio_name} · ${data.currency}` : "Name, currency, hours, and rules"} />
        </nav>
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

      {session.signedIn && section === "studio" && data ? (
        <form action={saveSettings} className="mt-5 space-y-4 rounded-[22px] border border-[#e6e1d8] bg-white p-5">
          <Field label="Studio name" name="studioName" defaultValue={data.studio_name} disabled={session.role !== "admin"} />
          <Field label="Currency" name="currency" defaultValue={data.currency} disabled={session.role !== "admin"} />
          <Field label="VAT rate (0.05 is 5%)" name="vatRate" defaultValue={String(data.vat_rate)} disabled={session.role !== "admin"} />
          <Field label="Standard working day (hours)" name="standardHours" defaultValue={String(data.standard_hours)} disabled={session.role !== "admin"} />
          <Field label="Overtime multiplier" name="otMultiplier" defaultValue={String(data.ot_multiplier)} disabled={session.role !== "admin"} />
          <label className="block text-sm text-[#6f6b64]">
            Material categories, one per line
            <textarea name="categories" defaultValue={categories} rows={6} disabled={session.role !== "admin"} className="mt-2 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 py-2 leading-7 text-[#1c1c1a] disabled:bg-[#f7f4ee]" />
          </label>
          <label className="flex items-start gap-2 text-sm leading-5 text-[#6f6b64]">
            <input className="mt-0.5 h-4 w-4 shrink-0 accent-[#1c1c1a]" name="selfApproval" type="checkbox" value="on" defaultChecked={Boolean(data.allow_self_approval)} disabled={session.role !== "admin"} />
            Allow a person to decide their own payment request
          </label>
          {session.role === "admin" ? <button className="h-11 w-full rounded-full bg-[#1c1c1a] px-6 text-sm text-white sm:w-auto">Save studio settings</button> : <p className="text-sm text-[#8a857c]">Only an admin can change these.</p>}
        </form>
      ) : null}
    </section>
  );
}

function Row({ href, title, detail }: { href: string; title: string; detail: string }) {
  return (
    <Link href={href} className="flex items-center justify-between gap-3 border-b border-[#f0ece6] px-5 py-4 last:border-b-0">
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

function Field({ label, name, defaultValue = "", disabled = false, type = "text", autoComplete }: { label: string; name: string; defaultValue?: string; disabled?: boolean; type?: string; autoComplete?: string }) {
  return (
    <label className="block text-sm text-[#6f6b64]">
      {label}
      <input name={name} type={type} defaultValue={defaultValue} disabled={disabled} autoComplete={autoComplete} required={type === "password"} className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a] disabled:bg-[#f7f4ee]" />
    </label>
  );
}
