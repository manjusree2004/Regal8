import Link from "@/components/intent-link";
import { setAccountStatus } from "@/app/actions/foundation";
import { SettingsRecords } from "@/components/settings-records";
import {
  AccountStatus,
  FoundationSetup,
  SettingsBanner,
  SettingsCrumb,
  SettingsDenied,
  SettingsHeading,
  primaryButton,
} from "@/components/settings-chrome";
import { settingsNotice } from "@/lib/settings-notice";
import { displayDate } from "@/lib/format";
import { foundationMissing, isUuid, profileColumns, related, requireSettingsAdmin, searchNeedle } from "@/lib/settings-query";

export const dynamic = "force-dynamic";

type Named = { name: string };
type Person = {
  id: string;
  full_name: string;
  email: string | null;
  employee_code: string | null;
  active: boolean | null;
  created_at: string;
  department: Named | Named[] | null;
  designation: Named | Named[] | null;
};

export default async function UserListPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; department?: string; designation?: string; status?: string; notice?: string; error?: string }>;
}) {
  const params = await searchParams;
  const gate = await requireSettingsAdmin();
  if (gate.denied || !gate.supabase) {
    return (
      <section>
        <SettingsCrumb items={[{ href: "/settings", label: "Settings" }, { label: "User management" }]} />
        <SettingsHeading title="User list" />
        <SettingsDenied message={gate.denied ?? "Supabase is not connected."} />
      </section>
    );
  }

  const q = searchNeedle(params.q);
  const department = params.department && isUuid(params.department) ? params.department : "";
  const designation = params.designation && isUuid(params.designation) ? params.designation : "";
  const status = params.status === "active" || params.status === "inactive" ? params.status : "";
  let request = gate.supabase.from("profiles").select(profileColumns).order("full_name").limit(500);
  if (department) request = request.eq("department_id", department);
  if (designation) request = request.eq("designation_id", designation);
  if (status === "active") request = request.eq("active", true);
  if (status === "inactive") request = request.eq("active", false);
  if (q) request = request.or(`full_name.ilike.%${q}%,email.ilike.%${q}%,employee_code.ilike.%${q}%`);

  const [people, departments, designations] = await Promise.all([
    request,
    gate.supabase.from("departments").select("id, name").order("name"),
    gate.supabase.from("designations").select("id, name").order("name"),
  ]);
  const missing = foundationMissing(people.error?.message) || foundationMissing(departments.error?.message) || foundationMissing(designations.error?.message);
  const filters = new URLSearchParams();
  if (params.q) filters.set("q", params.q);
  if (department) filters.set("department", department);
  if (designation) filters.set("designation", designation);
  if (status) filters.set("status", status);
  const back = `/settings/users${filters.toString() ? `?${filters.toString()}` : ""}`;

  return (
    <section>
      <SettingsCrumb items={[{ href: "/settings", label: "Settings" }, { label: "User list" }]} />
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <SettingsHeading title="User list" note="Accounts already in the studio. Project access stays on People." />
        <Link href="/settings/users/new" className={`${primaryButton} inline-flex w-full shrink-0 items-center justify-center sm:w-auto`}>Add user</Link>
      </div>
      <SettingsBanner notice={settingsNotice(params.notice)} error={params.error} />
      {missing ? <FoundationSetup message={people.error?.message || departments.error?.message || designations.error?.message} /> : null}
      {!missing && (people.error || departments.error) ? <p className="mt-4 text-sm text-[#8a4032]">{people.error?.message || departments.error?.message}</p> : null}
      {!missing ? (
        <>
          <form className="mt-5 flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end" action="/settings/users">
            <label className="w-full text-sm text-[#6f6b64] md:min-w-[16rem] md:flex-1">
              Search
              <input name="q" defaultValue={params.q ?? ""} placeholder="Name, email, or employee ID" className="mt-2 h-11 w-full rounded-full border border-[#e6e1d8] bg-white px-4 text-[#1c1c1a] outline-none focus:border-[#c4a574]" />
            </label>
            <Filter name="department" label="Department" value={department} options={departments.data ?? []} />
            <Filter name="designation" label="Designation" value={designation} options={designations.data ?? []} />
            <label className="w-full text-sm text-[#6f6b64] md:w-40">
              Status
              <select name="status" defaultValue={status} className="mt-2 h-11 w-full rounded-full border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]">
                <option value="">All</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
            <button className="h-11 rounded-full bg-[#1c1c1a] px-4 text-sm text-white">Apply</button>
            {filters.toString() ? <Link href="/settings/users" className="inline-flex h-11 items-center px-2 text-sm text-[#6f6b64] underline-offset-4 hover:underline">Clear</Link> : null}
          </form>
          <div className="mt-4">
            <SettingsRecords
              columns={["Employee ID", "Name", "Email", "Designation", "Department", "Status", "Created", ""]}
              empty="No people match these filters."
              rows={((people.data ?? []) as Person[]).map((person) => {
                const actions = (key: string) => (
                  <span key={key} className="flex flex-wrap items-center justify-end gap-3">
                    <Link href={`/settings/users/${person.id}/edit`} className="text-sm underline-offset-4 hover:underline">Edit</Link>
                    {gate.session.userId === person.id ? (
                      <span className="text-sm text-[#8a857c]">You</span>
                    ) : (
                      <form action={setAccountStatus}>
                        <input type="hidden" name="userId" value={person.id} />
                        <input type="hidden" name="back" value={back} />
                        <input type="hidden" name="status" value={person.active === false ? "active" : "inactive"} />
                        <button className="text-sm text-[#6f6b64] underline-offset-4 transition-colors hover:text-[#1c1c1a] hover:underline">
                          {person.active === false ? "Activate" : "Deactivate"}
                        </button>
                      </form>
                    )}
                  </span>
                );
                return {
                  key: person.id,
                  href: `/settings/users/${person.id}`,
                  title: person.full_name,
                  subtitle: person.email || "No email saved",
                  status: <AccountStatus active={person.active !== false} />,
                  details: [
                    { label: "Employee ID", value: person.employee_code || "—" },
                    { label: "Department", value: related(person.department)?.name || "—" },
                    { label: "Designation", value: related(person.designation)?.name || "—" },
                    { label: "Created", value: displayDate(person.created_at) || "—" },
                  ],
                  actions: actions("card"),
                  cells: [
                    person.employee_code || "—",
                    person.full_name,
                    person.email || "No email saved",
                    related(person.designation)?.name || "—",
                    related(person.department)?.name || "—",
                    <AccountStatus key={`${person.id}-status`} active={person.active !== false} />,
                    displayDate(person.created_at) || "—",
                    actions("table"),
                  ],
                };
              })}
            />
          </div>
        </>
      ) : null}
    </section>
  );
}

function Filter({ name, label, value, options }: { name: string; label: string; value: string; options: { id: string; name: string }[] }) {
  return (
    <label className="w-full text-sm text-[#6f6b64] md:w-44">
      {label}
      <select name={name} defaultValue={value} className="mt-2 h-11 w-full rounded-full border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]">
        <option value="">All</option>
        {options.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
      </select>
    </label>
  );
}
