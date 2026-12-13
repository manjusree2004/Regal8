import Link from "@/components/intent-link";
import { notFound } from "next/navigation";
import { setAccountStatus } from "@/app/actions/foundation";
import { SpecTable } from "@/components/studio-table";
import {
  AccountStatus,
  FoundationSetup,
  SettingsBanner,
  SettingsCrumb,
  SettingsDenied,
  SettingsHeading,
  primaryButton,
  quietButton,
} from "@/components/settings-chrome";
import { settingsNotice } from "@/lib/settings-notice";
import { displayDate } from "@/lib/format";
import { foundationMissing, isUuid, profileColumns, related, requireSettingsAdmin } from "@/lib/settings-query";
import { roleTitle } from "@/lib/studio";

export const dynamic = "force-dynamic";

type Named = { id?: string; name?: string; full_name?: string; active?: boolean };

export default async function UserDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; error?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  if (!isUuid(id)) notFound();
  const gate = await requireSettingsAdmin();
  if (gate.denied || !gate.supabase) {
    return (
      <section>
        <SettingsHeading title="User details" />
        <SettingsDenied message={gate.denied ?? "Supabase is not connected."} />
      </section>
    );
  }

  const { data, error } = await gate.supabase.from("profiles").select(profileColumns).eq("id", id).maybeSingle();
  if (error && foundationMissing(error.message)) {
    return (
      <section>
        <SettingsHeading title="User details" />
        <FoundationSetup message={error.message} />
      </section>
    );
  }
  if (error) return <p className="text-sm text-[#8a4032]">{error.message}</p>;
  if (!data) notFound();

  const department = related(data.department as Named | Named[] | null);
  const designation = related(data.designation as Named | Named[] | null);
  const manager = related(data.manager as Named | Named[] | null);
  const active = data.active !== false;
  const self = gate.session.userId === data.id;

  return (
    <section className="w-full min-w-0">
      <SettingsCrumb items={[{ href: "/settings", label: "Settings" }, { href: "/settings/users", label: "User list" }, { label: data.full_name }]} />
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <SettingsHeading title={data.full_name} note="Application profile. Sign-in still uses the existing account." />
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <Link href={`/settings/users/${data.id}/edit`} className={`${primaryButton} inline-flex items-center justify-center`}>Edit</Link>
          <Link href="/settings/users" className={`${quietButton} inline-flex items-center justify-center`}>Back to list</Link>
        </div>
      </div>
      <SettingsBanner notice={settingsNotice(query.notice)} error={query.error} />
      <div className="mt-5">
        <SpecTable
          rows={[
            { label: "Employee ID", value: data.employee_code || "—" },
            { label: "Name", value: data.full_name },
            { label: "Email", value: data.email || "No email saved" },
            { label: "Contact", value: data.phone || "—" },
            { label: "Designation", value: designation?.name || "—" },
            { label: "Department", value: department?.name || "—" },
            { label: "Reports to", value: manager?.full_name || "—" },
            { label: "Account role", value: roleTitle(data.role) },
            { label: "Account status", value: <AccountStatus active={active} /> },
            { label: "Created", value: displayDate(data.created_at) || "—" },
          ]}
        />
      </div>
      {self ? <p className="mt-4 text-sm text-[#6f6b64]">This is the account you are signed in with.</p> : (
        <form action={setAccountStatus} className="mt-4">
          <input type="hidden" name="userId" value={data.id} />
          <input type="hidden" name="back" value={`/settings/users/${data.id}`} />
          <input type="hidden" name="status" value={active ? "inactive" : "active"} />
          <button className={quietButton}>{active ? "Deactivate account" : "Activate account"}</button>
        </form>
      )}
    </section>
  );
}
