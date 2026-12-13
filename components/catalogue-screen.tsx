import Link from "@/components/intent-link";
import { DataTable } from "@/components/studio-table";
import {
  AccountStatus,
  SettingsBanner,
  SettingsCheck,
  SettingsCrumb,
  SettingsField,
  SettingsHeading,
  primaryButton,
  quietButton,
} from "@/components/settings-chrome";
import { settingsNotice } from "@/lib/settings-notice";

type Row = { id: string; name: string; active: boolean };

export function CatalogueScreen({
  title,
  note,
  crumb,
  path,
  action,
  rows,
  editing,
  notice,
  error,
}: {
  title: string;
  note: string;
  crumb: string;
  path: string;
  action: (formData: FormData) => Promise<void>;
  rows: Row[];
  editing: Row | null;
  notice?: string;
  error?: string;
}) {
  return (
    <section>
      <SettingsCrumb items={[{ href: "/settings", label: "Settings" }, { href: path, label: "Organisation" }, { label: crumb }]} />
      <SettingsHeading title={title} note={note} />
      <SettingsBanner notice={settingsNotice(notice)} error={error} />
      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[300px_minmax(0,1fr)]">
      <form action={action} className="space-y-4 rounded-[22px] border border-[#e6e1d8] bg-white p-5">
        {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
        <SettingsField label="Name" name="name" required defaultValue={editing?.name ?? ""} />
        <SettingsCheck name="active" label="Active" defaultChecked={editing ? editing.active : true} />
        <div className="flex flex-wrap gap-2">
          <button className={primaryButton}>{editing ? "Save changes" : `Add ${crumb.toLowerCase().replace(/s$/, "")}`}</button>
          {editing ? <Link href={path} className={`${quietButton} inline-flex items-center`}>Cancel</Link> : null}
        </div>
      </form>
      <div>
        <DataTable
          columns={["Name", "Status", ""]}
          empty={`No ${crumb.toLowerCase()} yet.`}
          rows={rows.map((row) => ({
            key: row.id,
            cells: [
              row.name,
              <AccountStatus key={`${row.id}-status`} active={row.active} />,
              <span key={`${row.id}-actions`} className="flex flex-wrap items-center justify-end gap-3">
                <Link href={`${path}?edit=${row.id}`} className="text-sm underline-offset-4 hover:underline">Edit</Link>
                <form action={action}>
                  <input type="hidden" name="id" value={row.id} />
                  <input type="hidden" name="name" value={row.name} />
                  {row.active ? null : <input type="hidden" name="active" value="on" />}
                  <button className="text-sm text-[#6f6b64] underline-offset-4 transition-colors hover:text-[#1c1c1a] hover:underline">
                    {row.active ? "Deactivate" : "Activate"}
                  </button>
                </form>
              </span>,
            ],
          }))}
        />
      </div>
      </div>
    </section>
  );
}
