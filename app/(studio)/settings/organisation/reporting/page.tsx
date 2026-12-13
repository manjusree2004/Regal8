import { saveReportingLine } from "@/app/actions/foundation";
import { ReportingView } from "@/components/reporting-view";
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
  reports_to: string | null;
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
      <form action={saveReportingLine} className="mt-4 grid w-full max-w-3xl gap-4 rounded-2xl border border-[#e6e1d8] bg-white p-4 sm:grid-cols-2">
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
      <ReportingView
        people={people.map((person) => ({
          id: person.id,
          name: person.full_name,
          designation: related(person.designation)?.name || "—",
          department: related(person.department)?.name || "—",
          managerId: person.reports_to,
          managerName: related(person.manager)?.full_name || "—",
        }))}
      />
    </section>
  );
}
