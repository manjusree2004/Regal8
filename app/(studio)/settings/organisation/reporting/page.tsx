import { saveReportingLine } from "@/app/actions/foundation";
import { ReportingView } from "@/components/reporting-view";
import {
  FoundationSetup,
  SettingsBanner,
  SettingsCrumb,
  SettingsDenied,
  SettingsHeading,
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
      <div className="flex items-start gap-3">
        <span className="mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#f7f1e6] text-[#a68456]">
          <OrgIcon />
        </span>
        <SettingsHeading title="Reporting structure" note="Who reports to whom, using the accounts already in the studio." />
      </div>
      <SettingsBanner notice={settingsNotice(query.notice)} error={query.error} />
      <ReportingView
        saveAction={saveReportingLine}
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

function OrgIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="5" r="2" />
      <circle cx="6" cy="17" r="2" />
      <circle cx="18" cy="17" r="2" />
      <path d="M12 7v4M12 11H6v4M12 11h6v4" />
    </svg>
  );
}
