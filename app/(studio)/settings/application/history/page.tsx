import { DataTable } from "@/components/studio-table";
import {
  FoundationSetup,
  SettingsCrumb,
  SettingsDenied,
  SettingsHeading,
  quietButton,
} from "@/components/settings-chrome";
import { foundationMissing, related, requireSettingsAdmin } from "@/lib/settings-query";

export const dynamic = "force-dynamic";

type Actor = { full_name: string };
type Entry = {
  id: string;
  kind: string;
  action: string;
  summary: string;
  previous_value: string | null;
  new_value: string | null;
  created_at: string;
  actor: Actor | Actor[] | null;
};

export default async function ConfigurationHistoryPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const query = await searchParams;
  const gate = await requireSettingsAdmin();
  if (gate.denied || !gate.supabase) {
    return (
      <section>
        <SettingsHeading title="Configuration history" />
        <SettingsDenied message={gate.denied ?? "Supabase is not connected."} />
      </section>
    );
  }

  const kind = query.kind && /^[a-z_]+$/.test(query.kind) ? query.kind : "";
  let request = gate.supabase
    .from("configuration_history")
    .select("id, kind, action, summary, previous_value, new_value, created_at, actor:profiles!configuration_history_actor_id_fkey(full_name)")
    .order("created_at", { ascending: false })
    .limit(200);
  if (kind) request = request.eq("kind", kind);
  const [history, kindRows] = await Promise.all([
    request,
    gate.supabase.from("configuration_history").select("kind").limit(500),
  ]);
  const missing = foundationMissing(history.error?.message) || foundationMissing(kindRows.error?.message);
  if (missing) {
    return (
      <section>
        <SettingsHeading title="Configuration history" />
        <FoundationSetup message={history.error?.message || kindRows.error?.message} />
      </section>
    );
  }
  if (history.error) return <p className="text-sm text-[#8a4032]">{history.error.message}</p>;

  const kinds = [...new Set((kindRows.data ?? []).map((row) => String(row.kind)))].sort();
  const rows = (history.data ?? []) as Entry[];

  return (
    <section>
      <SettingsCrumb items={[{ href: "/settings", label: "Settings" }, { href: "/settings/application", label: "General settings" }, { label: "Configuration history" }]} />
      <SettingsHeading title="Configuration history" note="Changes to settings, departments, designations, permissions, and user profiles. The newest 200 rows are shown." />
      {kinds.length > 0 ? (
        <form action="/settings/application/history" className="mt-5 flex flex-wrap items-end gap-2">
          <label className="text-sm text-[#6f6b64]">
            Area
            <select name="kind" defaultValue={kind} className="mt-2 h-11 rounded-full border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]">
              <option value="">All</option>
              {kinds.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <button className={quietButton}>Filter</button>
        </form>
      ) : null}
      <div className="mt-4">
        <DataTable
          columns={["When", "Area", "Action", "Summary", "Previous", "New", "By"]}
          empty="No configuration changes have been recorded."
          rows={rows.map((row) => ({
            key: row.id,
            cells: [
              when(row.created_at),
              row.kind,
              row.action,
              row.summary,
              row.previous_value || "—",
              row.new_value || "—",
              related(row.actor)?.full_name || "—",
            ],
          }))}
        />
      </div>
    </section>
  );
}

function when(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
