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
    <section className="w-full min-w-0">
      <SettingsCrumb items={[{ href: "/settings", label: "Settings" }, { label: "Access configuration" }]} />
      <SettingsHeading
        title="Access configuration"
        note="Grants stored here are ready for a later permission matrix. They do not change who can sign in, and they do not replace the checks already enforced in the database."
      />
      <SettingsBanner notice={settingsNotice(query.notice)} error={query.error} />
      {roles.length === 0 ? <p className="mt-4 text-sm text-[#6f6b64]">No account roles were returned from the database.</p> : (
        <div className="mt-5 flex flex-wrap gap-2">
          {roles.map((role) => (
            <Link
              key={role}
              href={`/settings/access?role=${role}`}
              aria-current={role === requested ? "page" : undefined}
              className={`rounded-full px-3 py-2 text-sm transition-colors ${role === requested ? "bg-[#1c1c1a] text-white" : "border border-[#e6e1d8] bg-white text-[#4d4a45] hover:border-[#c4a574]"}`}
            >
              {roleTitle(role)}
            </Link>
          ))}
        </div>
      )}
      {requested ? <p className="mt-3 text-sm text-[#6f6b64]">Showing stored grants for {roleTitle(requested)}. Saving here does not change who can sign in.</p> : null}
      {definitions.length === 0 ? (
        <p className="mt-5 rounded-2xl border border-[#e6e1d8] bg-white px-4 py-8 text-sm text-[#6f6b64]">
          No permissions have been defined. <Link href="/settings/access/permissions" className="underline-offset-4 hover:underline">Add them in Permission structure</Link>.
        </p>
      ) : (
        <form action={saveRoleGrants} className="mt-4 min-w-0 max-w-full rounded-2xl border border-[#e6e1d8] bg-white">
          <input type="hidden" name="role" value={requested} />
          <div className="w-full max-w-full overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[36rem] border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#e6e1d8] bg-[#fbf9f6] text-left text-xs text-[#8a857c]">
                  <th className="px-4 py-3 font-medium">Grant</th>
                  <th className="px-4 py-3 font-medium">Module</th>
                  <th className="px-4 py-3 font-medium">Capability</th>
                  <th className="px-4 py-3 font-medium">Description</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {definitions.map((item) => (
                  <tr key={item.id} className="border-t border-[#f0ece6]">
                    <td className="px-4 py-3">
                      <input name="permissionId" type="checkbox" value={item.id} defaultChecked={granted.has(item.id)} aria-label={`Grant ${item.label}`} className="h-4 w-4 accent-[#1c1c1a]" />
                    </td>
                    <td className="px-4 py-3">{item.module_key}</td>
                    <td className="px-4 py-3">{item.capability}</td>
                    <td className="px-4 py-3">{item.label}</td>
                    <td className="px-4 py-3"><AccountStatus active={item.active} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-[#f0ece6] px-4 py-3">
            <button className={primaryButton}>Save grants for this role</button>
          </div>
        </form>
      )}
    </section>
  );
}
