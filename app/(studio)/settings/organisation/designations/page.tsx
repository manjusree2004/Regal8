import { saveDesignation } from "@/app/actions/foundation";
import { CatalogueScreen } from "@/components/catalogue-screen";
import { FoundationSetup, SettingsCrumb, SettingsDenied, SettingsHeading } from "@/components/settings-chrome";
import { foundationMissing, isUuid, requireSettingsAdmin } from "@/lib/settings-query";

export const dynamic = "force-dynamic";

export default async function DesignationsPage({ searchParams }: { searchParams: Promise<{ edit?: string; add?: string; notice?: string; error?: string }> }) {
  const query = await searchParams;
  const gate = await requireSettingsAdmin();
  if (gate.denied || !gate.supabase) {
    return (
      <section>
        <SettingsCrumb items={[{ href: "/settings", label: "Settings" }, { label: "Designations" }]} />
        <SettingsHeading title="Designations" />
        <SettingsDenied message={gate.denied ?? "Supabase is not connected."} />
      </section>
    );
  }
  const { data, error } = await gate.supabase.from("designations").select("id, name, active").order("name");
  if (error && foundationMissing(error.message)) {
    return (
      <section>
        <SettingsHeading title="Designations" />
        <FoundationSetup message={error.message} />
      </section>
    );
  }
  if (error) return <p className="text-sm text-[#8a4032]">{error.message}</p>;
  const rows = data ?? [];
  const editing = query.edit && isUuid(query.edit) ? rows.find((row) => row.id === query.edit) ?? null : null;
  return (
    <CatalogueScreen
      title="Designations"
      note="Designation names are stored in the database. Nothing is filled in until someone adds it here."
      crumb="Designations"
      path="/settings/organisation/designations"
      action={saveDesignation}
      rows={rows}
      editing={editing}
      adding={query.add === "1" && !editing}
      notice={query.notice}
      error={query.error}
    />
  );
}
