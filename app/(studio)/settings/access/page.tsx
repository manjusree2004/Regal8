import Link from "@/components/intent-link";
import { saveRoleGrants } from "@/app/actions/foundation";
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
import { foundationMissing, requireSettingsAdmin, stringList } from "@/lib/settings-query";
import { roleTitle } from "@/lib/studio";

export const dynamic = "force-dynamic";

type Definition = { id: string; module_key: string; capability: string; label: string; active: boolean };

export default async function AccessPage({ searchParams }: { searchParams: Promise<{ role?: string; notice?: string; error?: string }> }) {
  const query = await searchParams;
  const gate = await requireSettingsAdmin();
  if (gate.denied || !gate.supabase) {
    return (
      <section>
        <SettingsHeading title="Access configuration" />
        <SettingsDenied message={gate.denied ?? "Supabase is not connected."} />
      </section>
    );
  }

  const [rolesResult, definitionsResult] = await Promise.all([
    gate.supabase.rpc("list_studio_roles"),
    gate.supabase.from("permission_definitions").select("id, module_key, capability, label, active").order("module_key"),
  ]);
  const missing = foundationMissing(rolesResult.error?.message) || foundationMissing(definitionsResult.error?.message);
  if (missing) {
    return (
      <section>
        <SettingsHeading title="Access configuration" />
        <FoundationSetup message={rolesResult.error?.message || definitionsResult.error?.message} />
      </section>
    );
  }
  if (rolesResult.error || definitionsResult.error) {
    return <p className="text-sm text-[#8a4032]">{rolesResult.error?.message || definitionsResult.error?.message}</p>;
  }

  const roles = stringList(rolesResult.data);
  const requested = query.role && roles.includes(query.role) ? query.role : roles[0] ?? "";
  const definitions = (definitionsResult.data ?? []) as Definition[];
  const grants = requested
    ? await gate.supabase.from("role_permission_grants").select("permission_id").eq("role", requested)
    : { data: [], error: null };
  if (grants.error) return <p className="text-sm text-[#8a4032]">{grants.error.message}</p>;
  const granted = new Set((grants.data ?? []).map((row) => row.permission_id as string));

  return (
    <section className="max-w-3xl">
      <SettingsCrumb items={[{ href: "/settings", label: "Settings" }, { label: "Access configuration" }]} />
      <SettingsHeading
        title="Access configuration"
        note="Grants stored here are ready for a later permission matrix. They do not change who can sign in, and they do not replace the checks already enforced in the database."
      />
      <SettingsBanner notice={settingsNotice(query.notice)} error={query.error} />
      {roles.length === 0 ? <p className="mt-4 text-sm text-[#6f6b64]">No account roles were returned from the database.</p> : (
        <form action="/settings/access" className="mt-5 flex flex-wrap items-end gap-2">
          <label className="text-sm text-[#6f6b64]">
            Existing role
            <select name="role" defaultValue={requested} className="mt-2 h-11 rounded-full border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]">
              {roles.map((role) => <option key={role} value={role}>{roleTitle(role)}</option>)}
            </select>
          </label>
          <button className={quietButton}>Show</button>
        </form>
      )}
      {definitions.length === 0 ? (
        <p className="mt-5 text-sm text-[#6f6b64]">
          No permissions have been defined. <Link href="/settings/access/permissions" className="underline-offset-4 hover:underline">Add them in Permission structure</Link>.
        </p>
      ) : (
        <form action={saveRoleGrants} className="mt-5 space-y-3 rounded-[22px] border border-[#e6e1d8] bg-white p-5">
          <input type="hidden" name="role" value={requested} />
          <ul className="divide-y divide-[#f0ece6]">
            {definitions.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-3 py-3">
                <label className="flex items-start gap-3 text-sm">
                  <input name="permissionId" type="checkbox" value={item.id} defaultChecked={granted.has(item.id)} className="mt-0.5 h-4 w-4 accent-[#1c1c1a]" />
                  <span>
                    <span className="block font-medium text-[#1c1c1a]">{item.label}</span>
                    <span className="mt-0.5 block text-[#6f6b64]">{item.module_key} · {item.capability}</span>
                  </span>
                </label>
                <AccountStatus active={item.active} />
              </li>
            ))}
          </ul>
          <button className={primaryButton}>Save grants for this role</button>
        </form>
      )}
    </section>
  );
}
