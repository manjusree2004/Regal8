import Link from "@/components/intent-link";
import { notFound } from "next/navigation";
import { updateManagedUser } from "@/app/actions/foundation";
import {
  FoundationSetup,
  SettingsBanner,
  SettingsChoice,
  SettingsCrumb,
  SettingsDenied,
  SettingsField,
  SettingsHeading,
  primaryButton,
  quietButton,
} from "@/components/settings-chrome";
import { settingsNotice } from "@/lib/settings-notice";
import { foundationMissing, isUuid, requireSettingsAdmin } from "@/lib/settings-query";

export const dynamic = "force-dynamic";

type Choice = { id: string; name: string; active: boolean };

export default async function EditUserPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  if (!isUuid(id)) notFound();
  const gate = await requireSettingsAdmin();
  if (gate.denied || !gate.supabase) {
    return (
      <section>
        <SettingsHeading title="Edit user" />
        <SettingsDenied message={gate.denied ?? "Supabase is not connected."} />
      </section>
    );
  }

  const [person, departments, designations] = await Promise.all([
    gate.supabase.from("profiles").select("id, full_name, email, phone, employee_code, active, department_id, designation_id").eq("id", id).maybeSingle(),
    gate.supabase.from("departments").select("id, name, active").order("name"),
    gate.supabase.from("designations").select("id, name, active").order("name"),
  ]);
  const missing = foundationMissing(person.error?.message) || foundationMissing(departments.error?.message) || foundationMissing(designations.error?.message);
  if (missing) {
    return (
      <section>
        <SettingsHeading title="Edit user" />
        <FoundationSetup message={person.error?.message || departments.error?.message} />
      </section>
    );
  }
  if (person.error) return <p className="text-sm text-[#8a4032]">{person.error.message}</p>;
  const profile = person.data;
  if (!profile) notFound();

  const self = gate.session.userId === profile.id;
  const active = profile.active !== false;
  const departmentOptions = ((departments.data ?? []) as Choice[]).filter((item) => item.active || item.id === profile.department_id);
  const designationOptions = ((designations.data ?? []) as Choice[]).filter((item) => item.active || item.id === profile.designation_id);

  return (
    <section className="w-full min-w-0">
      <SettingsCrumb items={[
        { href: "/settings", label: "Settings" },
        { href: "/settings/users", label: "User list" },
        { href: `/settings/users/${profile.id}`, label: profile.full_name },
        { label: "Edit" },
      ]} />
      <SettingsHeading title="Edit user" note="Saves the application profile. The password stays in the existing sign-in system." />
      <SettingsBanner notice={settingsNotice(query.notice)} error={query.error} />
      <form action={updateManagedUser} className="mt-4 grid w-full max-w-3xl gap-4 rounded-2xl border border-[#e6e1d8] bg-white p-4 sm:grid-cols-2">
        <input type="hidden" name="userId" value={profile.id} />
        <SettingsField label="Full name" name="name" required defaultValue={profile.full_name} />
        <SettingsField label="Email" name="email" type="email" required defaultValue={profile.email ?? ""} hint="They sign in with this email." />
        <SettingsField label="Employee ID" name="employeeCode" defaultValue={profile.employee_code ?? ""} />
        <SettingsChoice label="Designation" name="designationId" defaultValue={profile.designation_id ?? ""}>
          <option value="">None</option>
          {designationOptions.map((item) => <option key={item.id} value={item.id}>{item.name}{item.active ? "" : " (inactive)"}</option>)}
        </SettingsChoice>
        <SettingsChoice label="Department" name="departmentId" defaultValue={profile.department_id ?? ""}>
          <option value="">None</option>
          {departmentOptions.map((item) => <option key={item.id} value={item.id}>{item.name}{item.active ? "" : " (inactive)"}</option>)}
        </SettingsChoice>
        <SettingsField label="Contact number" name="phone" type="tel" defaultValue={profile.phone ?? ""} />
        <SettingsChoice label="Account status" name="status" defaultValue={active ? "active" : "inactive"} disabled={self}>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </SettingsChoice>
        {self ? <input type="hidden" name="status" value={active ? "active" : "inactive"} /> : null}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <button className={primaryButton}>Save profile</button>
          <Link href={`/settings/users/${profile.id}`} className={`${quietButton} inline-flex items-center`}>Cancel</Link>
        </div>
      </form>
    </section>
  );
}
