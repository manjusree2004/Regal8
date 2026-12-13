import { saveReportingLine } from "@/app/actions/foundation";
import { DataTable } from "@/components/studio-table";
import {
  FoundationSetup,
  SettingsBanner,
  SettingsChoice,
  SettingsCrumb,
  SettingsDenied,
  SettingsHeading,
  primaryButton,
} from "@/components/settings-chrome";
import { settingsNotice } from "@/lib/settings-notice";
import { foundationMissing, profileColumns, related, requireSettingsAdmin } from "@/lib/settings-query";

export const dynamic = "force-dynamic";

type Named = { name?: string; full_name?: string };
type Person = {
  id: string;
  full_name: string;
  department: Named | Named[] | null;
  designation: Named | Named[] | null;
  manager: Named | Named[] | null;
};

export default async function ReportingPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const query = await searchParams;
  const gate = await requireSettingsAdmin();
  if (gate.denied || !gate.supabase) {
    return (
      <section>
        <SettingsHeading title="Reporting structure" />
        <SettingsDenied message={gate.denied ?? "Supabase is not connected."} />
      </section>
    );
  }
  const { data, error } = await gate.supabase.from("profiles").select(profileColumns).order("full_name");
  if (error && foundationMissing(error.message)) {
    return (
      <section>
        <SettingsHeading title="Reporting structure" />
        <FoundationSetup message={error.message} />
      </section>
    );
  }
  if (error) return <p className="text-sm text-[#8a4032]">{error.message}</p>;
  const people = (data ?? []) as Person[];

  return (
    <section>
      <SettingsCrumb items={[{ href: "/settings", label: "Settings" }, { href: "/settings/organisation/departments", label: "Organisation" }, { label: "Reporting structure" }]} />
      <SettingsHeading title="Reporting structure" note="Connect each person to the person they report to. A chart of the whole studio comes in a later phase." />
      <SettingsBanner notice={settingsNotice(query.notice)} error={query.error} />
      <form action={saveReportingLine} className="mt-5 grid max-w-xl gap-4 rounded-[22px] border border-[#e6e1d8] bg-white p-5 sm:grid-cols-2">
        <SettingsChoice label="Employee" name="userId" required>
          <option value="">Choose</option>
          {people.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
        </SettingsChoice>
        <SettingsChoice label="Reports to" name="reportsTo">
          <option value="">No manager</option>
          {people.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
        </SettingsChoice>
        <div className="sm:col-span-2">
          <button className={primaryButton}>Save reporting line</button>
        </div>
      </form>
      <div className="mt-5">
        <DataTable
          columns={["Employee", "Designation", "Department", "Reports to"]}
          empty="No people are visible to this account."
          rows={people.map((person) => ({
            key: person.id,
            href: `/settings/users/${person.id}`,
            cells: [
              person.full_name,
              related(person.designation)?.name || "—",
              related(person.department)?.name || "—",
              related(person.manager)?.full_name || "—",
            ],
          }))}
        />
      </div>
    </section>
  );
}
