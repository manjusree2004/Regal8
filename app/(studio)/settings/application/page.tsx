import Link from "@/components/intent-link";
import { saveAppSetting } from "@/app/actions/foundation";
import { saveSettings } from "@/app/actions/settings";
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
import { displayDate } from "@/lib/format";
import { foundationMissing, isUuid, stringList } from "@/lib/settings-query";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

type Setting = {
  id: string;
  setting_key: string;
  setting_value: string;
  description: string | null;
  data_type: string;
  active: boolean;
  updated_at: string;
};

export default async function ApplicationSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string; notice?: string; error?: string }>;
}) {
  const query = await searchParams;
  const session = await loadStudioSession();
  if (!session.signedIn) {
    return (
      <section>
        <SettingsHeading title="General settings" />
        <SettingsDenied message="Sign in to open settings." />
      </section>
    );
  }
  const supabase = await createClient();
  if (!supabase) return <SettingsDenied message="Supabase is not connected." />;
  const admin = session.role === "admin";

  const [loaded, unitColumn, settings, types] = await Promise.all([
    supabase.from("company_settings").select("studio_name, currency, vat_rate, standard_hours, ot_multiplier, allow_self_approval, material_categories").eq("id", 1).maybeSingle(),
    supabase.from("company_settings").select("material_units").eq("id", 1).maybeSingle(),
    supabase.from("app_settings").select("id, setting_key, setting_value, description, data_type, active, updated_at").order("setting_key"),
    supabase.rpc("list_setting_data_types"),
  ]);
  const fallback = loaded.error
    ? await supabase.from("company_settings").select("studio_name, currency, vat_rate, standard_hours, ot_multiplier").eq("id", 1).maybeSingle()
    : null;
  const studio = (loaded.data ?? fallback?.data ?? null) as {
    studio_name: string;
    currency: string;
    vat_rate: number;
    standard_hours: number;
    ot_multiplier: number;
    allow_self_approval?: boolean;
    material_categories?: string[];
  } | null;
  const studioError = loaded.data ? null : fallback?.error ?? loaded.error;
  const categories = Array.isArray(studio?.material_categories) ? studio.material_categories.join("\n") : "";
  const unitsReady = !unitColumn.error;
  const units = unitsReady && Array.isArray(unitColumn.data?.material_units) ? unitColumn.data.material_units.join("\n") : "";
  const rows = (settings.data ?? []) as Setting[];
  const editing = query.edit && isUuid(query.edit) ? rows.find((row) => row.id === query.edit) ?? null : null;
  const dataTypes = stringList(types.data);
  const settingsMissing = foundationMissing(settings.error?.message) || foundationMissing(types.error?.message);

  return (
    <section>
      <SettingsCrumb items={[{ href: "/settings", label: "Settings" }, { label: "General settings" }]} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <SettingsHeading title="General settings" note="Studio values already in use, plus configuration keys later modules can read. Do not store passwords or keys here." />
        {admin ? (
          <div className="flex flex-wrap gap-2">
            <Link href="/settings/application/lists" className={`${quietButton} inline-flex items-center`}>Business lists</Link>
            <Link href="/settings/application/history" className={`${quietButton} inline-flex items-center`}>Configuration history</Link>
          </div>
        ) : null}
      </div>
      <SettingsBanner notice={settingsNotice(query.notice)} error={query.error} />
      {studioError ? <p className="mt-4 text-sm text-[#8a4032]">{studioError.message}</p> : null}
      <div className="mt-4 grid items-start gap-4 xl:grid-cols-2">
      {studio ? (
        <form action={saveSettings} className="space-y-4 rounded-2xl border border-[#e6e1d8] bg-white p-4">
          <h2 className="text-lg font-semibold">Studio</h2>
          <SettingsField label="Studio name" name="studioName" defaultValue={studio.studio_name} disabled={!admin} />
          <SettingsField label="Currency" name="currency" defaultValue={studio.currency} disabled={!admin} />
          <SettingsField label="VAT rate (0.05 is 5%)" name="vatRate" defaultValue={String(studio.vat_rate)} disabled={!admin} />
          <SettingsField label="Standard working day (hours)" name="standardHours" defaultValue={String(studio.standard_hours)} disabled={!admin} />
          <SettingsField label="Overtime multiplier" name="otMultiplier" defaultValue={String(studio.ot_multiplier)} disabled={!admin} />
          <label className="block text-sm text-[#6f6b64]">
            Material categories, one per line
            <textarea name="categories" defaultValue={categories} rows={6} disabled={!admin} className="mt-2 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 py-2 leading-7 text-[#1c1c1a] disabled:bg-[#f7f4ee]" />
          </label>
          {unitsReady ? (
            <label className="block text-sm text-[#6f6b64]">
              Material units, one code per line
              <textarea name="units" defaultValue={units} rows={6} disabled={!admin} placeholder="One code per line" className="mt-2 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 py-2 leading-7 text-[#1c1c1a] disabled:bg-[#f7f4ee]" />
            </label>
          ) : (
            <p className="text-sm leading-6 text-[#6f6b64]">The unit list is not on the database yet. Run migration 0023 once in Supabase. Until then, each material keeps the unit already stored on it.</p>
          )}
          <SettingsCheck name="selfApproval" label="Allow a person to decide their own payment request" defaultChecked={Boolean(studio.allow_self_approval)} disabled={!admin} />
          {admin ? <button className={primaryButton}>Save studio settings</button> : <p className="text-sm text-[#8a857c]">Only an admin can change these.</p>}
        </form>
      ) : null}

      <div>
        <h2 className="text-lg font-semibold">Configurable values</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6f6b64]">Each row is a key, a value, and a type. Add only what a module needs.</p>
        {settingsMissing ? <FoundationSetup message={settings.error?.message || types.error?.message} /> : null}
        {!settingsMissing && settings.error ? <p className="mt-4 text-sm text-[#8a4032]">{settings.error.message}</p> : null}
        {!settingsMissing && admin ? (
          <form action={saveAppSetting} className="mt-4 space-y-4 rounded-2xl border border-[#e6e1d8] bg-white p-4">
            {editing ? <input type="hidden" name="id" value={editing.id} /> : (
              <SettingsField label="Key" name="settingKey" required hint="Lowercase letters, numbers, and underscores." />
            )}
            {editing ? <p className="text-sm text-[#6f6b64]">Key <span className="font-medium text-[#1c1c1a]">{editing.setting_key}</span></p> : null}
            <SettingsChoice label="Data type" name="dataType" required defaultValue={editing?.data_type ?? ""}>
              <option value="">Choose</option>
              {dataTypes.map((type) => <option key={type} value={type}>{type}</option>)}
            </SettingsChoice>
            <label className="block text-sm text-[#6f6b64]">
              Value
              <textarea name="settingValue" required rows={3} defaultValue={editing?.setting_value ?? ""} className="mt-2 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 py-2 text-[#1c1c1a]" />
            </label>
            <label className="block text-sm text-[#6f6b64]">
              Description
              <textarea name="description" rows={2} defaultValue={editing?.description ?? ""} className="mt-2 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 py-2 text-[#1c1c1a]" />
            </label>
            <SettingsCheck name="active" label="Active" defaultChecked={editing ? editing.active : true} />
            <div className="flex flex-wrap gap-2">
              <button className={primaryButton}>{editing ? "Save setting" : "Add setting"}</button>
              {editing ? <Link href="/settings/application" className={`${quietButton} inline-flex items-center`}>Cancel</Link> : null}
            </div>
          </form>
        ) : null}
      </div>
        {!settingsMissing ? (
          <div className="xl:col-span-2">
            <DataTable
              columns={["Key", "Value", "Type", "Status", "Updated", ""]}
              empty="No configurable values yet."
              rows={rows.map((row) => ({
                key: row.id,
                cells: [
                  row.setting_key,
                  <span key={`${row.id}-value`} className="block max-w-xs truncate">{row.setting_value}</span>,
                  row.data_type,
                  <AccountStatus key={`${row.id}-status`} active={row.active} />,
                  displayDate(row.updated_at) || "—",
                  admin ? <Link key={`${row.id}-edit`} href={`/settings/application?edit=${row.id}`} className="text-sm underline-offset-4 hover:underline">Edit</Link> : "—",
                ],
              }))}
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}
