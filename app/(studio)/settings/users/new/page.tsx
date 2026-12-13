import { UserCreateForm } from "@/components/user-create-form";
import { FoundationSetup, SettingsCrumb, SettingsDenied, SettingsHeading } from "@/components/settings-chrome";
import { foundationMissing, requireSettingsAdmin, stringList } from "@/lib/settings-query";
import { roleTitle } from "@/lib/studio";

export const dynamic = "force-dynamic";

export default async function AddUserPage() {
  const gate = await requireSettingsAdmin();
  if (gate.denied || !gate.supabase) {
    return (
      <section>
        <SettingsCrumb items={[{ href: "/settings", label: "Settings" }, { href: "/settings/users", label: "User management" }, { label: "Add user" }]} />
        <SettingsHeading title="Add user" />
        <SettingsDenied message={gate.denied ?? "Supabase is not connected."} />
      </section>
    );
  }

  const [roles, departments, designations] = await Promise.all([
    gate.supabase.rpc("list_studio_roles"),
    gate.supabase.from("departments").select("id, name").eq("active", true).order("name"),
    gate.supabase.from("designations").select("id, name").eq("active", true).order("name"),
  ]);
  const missing = foundationMissing(roles.error?.message) || foundationMissing(departments.error?.message) || foundationMissing(designations.error?.message);

  return (
    <section>
      <SettingsCrumb items={[{ href: "/settings", label: "Settings" }, { href: "/settings/users", label: "User list" }, { label: "Add user" }]} />
      <SettingsHeading title="Add user" note="The invitation uses the existing sign-in system. The person chooses their own password from the link." />
      {missing ? <FoundationSetup message={roles.error?.message || departments.error?.message || designations.error?.message} /> : (
        <UserCreateForm
          roles={stringList(roles.data).map((role) => ({ value: role, label: roleTitle(role) }))}
          departments={departments.data ?? []}
          designations={designations.data ?? []}
        />
      )}
    </section>
  );
}
