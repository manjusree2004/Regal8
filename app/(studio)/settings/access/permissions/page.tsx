import Link from "@/components/intent-link";
import { savePermissionDefinition } from "@/app/actions/foundation";
import { DataTable } from "@/components/studio-table";
import {
  AccountStatus,
  FoundationSetup,
  SettingsBanner,
  SettingsCheck,
  SettingsChoice,
  SettingsCrumb,
  SettingsDenied,
  SettingsField,
  SettingsHeading,
  primaryButton,
  quietButton,
} from "@/components/settings-chrome";
import { settingsNotice } from "@/lib/settings-notice";
import { foundationMissing, isUuid, requireSettingsAdmin, stringList } from "@/lib/settings-query";

export const dynamic = "force-dynamic";

type Definition = {
  id: string;
  module_key: string;
  capability: string;
  label: string;
  description: string | null;
  active: boolean;
};

export default async function PermissionStructurePage({ searchParams }: { searchParams: Promise<{ edit?: string; new?: string; notice?: string; error?: string }> }) {
  const query = await searchParams;
  const gate = await requireSettingsAdmin();
  if (gate.denied || !gate.supabase) {
    return (
      <section>
        <SettingsHeading title="Permission structure" />
        <SettingsDenied message={gate.denied ?? "Supabase is not connected."} />
      </section>
    );
  }

  const [capabilities, definitions] = await Promise.all([
    gate.supabase.rpc("list_permission_capabilities"),
    gate.supabase.from("permission_definitions").select("id, module_key, capability, label, description, active").order("module_key"),
  ]);
  const missing = foundationMissing(capabilities.error?.message) || foundationMissing(definitions.error?.message);
  if (missing) {
    return (
      <section>
        <SettingsHeading title="Permission structure" />
        <FoundationSetup message={capabilities.error?.message || definitions.error?.message} />
      </section>
    );
  }
  if (capabilities.error || definitions.error) {
    return <p className="text-sm text-[#8a4032]">{capabilities.error?.message || definitions.error?.message}</p>;
  }

  const rows = (definitions.data ?? []) as Definition[];
  const editing = query.edit && isUuid(query.edit) ? rows.find((row) => row.id === query.edit) ?? null : null;
  const capabilityOptions = stringList(capabilities.data);

  return (
    <section>
      <SettingsCrumb items={[{ href: "/settings", label: "Settings" }, { href: "/settings/access", label: "Access" }, { label: "Permission structure" }]} />
      <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <SettingsHeading
          title="Permission structure"
          note="Define a module and a capability. Nothing is granted until Access configuration says so, and existing database rules stay in place."
        />
        {editing || query.new === "1" ? null : (
          <Link href="/settings/access/permissions?new=1" className={`${primaryButton} inline-flex w-full shrink-0 items-center justify-center sm:w-auto`}>
            Add permission
          </Link>
        )}
      </div>
      <SettingsBanner notice={settingsNotice(query.notice)} error={query.error} />
      {editing || query.new === "1" ? (
      <form action={savePermissionDefinition} className="mt-4 grid w-full gap-4 rounded-2xl border border-[#e6e1d8] bg-white p-4 sm:grid-cols-2">
        {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
        <SettingsField label="Module key" name="moduleKey" required defaultValue={editing?.module_key ?? ""} hint="Lowercase letters, numbers, and underscores." />
        <SettingsChoice label="Capability" name="capability" required defaultValue={editing?.capability ?? ""}>
          <option value="">Choose</option>
          {capabilityOptions.map((capability) => <option key={capability} value={capability}>{capability}</option>)}
        </SettingsChoice>
        <SettingsField label="Label" name="label" required defaultValue={editing?.label ?? ""} />
        <label className="block text-sm text-[#6f6b64] sm:col-span-2">
          Description
          <textarea name="description" rows={3} defaultValue={editing?.description ?? ""} className="mt-2 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 py-2 text-[#1c1c1a]" />
        </label>
        <div className="sm:col-span-2">
          <SettingsCheck name="active" label="Active" defaultChecked={editing ? editing.active : true} />
        </div>
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <button className={primaryButton}>{editing ? "Save permission" : "Add permission"}</button>
          <Link href="/settings/access/permissions" className={`${quietButton} inline-flex items-center`}>Cancel</Link>
        </div>
      </form>
      ) : null}
      <div className="mt-4">
        <DataTable
          columns={["Module", "Capability", "Label", "Status", ""]}
          empty="No permissions have been defined."
          rows={rows.map((row) => ({
            key: row.id,
            cells: [
              row.module_key,
              row.capability,
              row.label,
              <AccountStatus key={`${row.id}-status`} active={row.active} />,
              <Link key={`${row.id}-edit`} href={`/settings/access/permissions?edit=${row.id}`} className="text-sm underline-offset-4 hover:underline">Edit</Link>,
            ],
          }))}
        />
      </div>
    </section>
  );
}
