import Link from "@/components/intent-link";
import { AdminDelete } from "@/components/admin-delete";
import { AutoForm } from "@/components/auto-form";
import { GoldButton, ModuleScreen, SearchField, StatusPill } from "@/components/materials-kit";
import { DataTable } from "@/components/studio-table";
import { displayDate } from "@/lib/format";
import { loadMaterialCentre } from "@/lib/materials";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function SuppliersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const filters = await searchParams;
  const data = await loadMaterialCentre({ includeLedger: true, includeStock: false, includeProjects: false, includeSuppliers: false, includeSettings: false });
  if (!data.access.suppliers) {
    return <p className="text-sm text-[#6f6b64]">Supplier details are hidden for this account.</p>;
  }
  const lastSupply = new Map<string, string>();
  for (const row of data.ledger) {
    if (!row.supplier_name || row.kind !== "receipt") continue;
    const key = row.supplier_name.trim().toLowerCase();
    const current = lastSupply.get(key);
    if (!current || row.txn_date > current) lastSupply.set(key, row.txn_date);
  }
  const supabase = data.access.session.signedIn ? await createClient() : null;
  const full = supabase
    ? await supabase.from("suppliers").select("id, name, phone, email, notes, contact_person, address, categories").eq("active", true).order("name")
    : { data: [], error: null };
  const basic = full.error && /contact_person|address|categories/i.test(full.error.message) && supabase
    ? await supabase.from("suppliers").select("id, name, phone, email, notes").eq("active", true).order("name")
    : null;
  const rows = (basic?.data ?? full.data ?? []).filter((supplier) => {
    const query = (filters.q ?? "").trim().toLowerCase();
    return !query || supplier.name.toLowerCase().includes(query);
  });
  const error = basic ? basic.error : full.error;

  return (
    <ModuleScreen
      step={3}
      title="Supplier Management"
      crumb={[{ href: "/materials", label: "Materials" }, { label: "Suppliers" }]}
      heading="Suppliers"
      note="Manage supplier details and price history."
      action={data.access.admin ? <GoldButton href="/materials/suppliers/new">Add Supplier</GoldButton> : null}
    >
      {error ? <p className="text-sm text-[#8a4032]">{error.message}</p> : null}
      <AutoForm action="/materials/suppliers">
        <SearchField name="q" defaultValue={filters.q ?? ""} placeholder="Search supplier..." />
      </AutoForm>
      <DataTable
        columns={["Supplier Name", "Category", "Contact", "Last Supply", "Status", ...(data.access.admin ? ["Delete"] : [])]}
        empty="No suppliers have been saved."
        rows={rows.map((supplier) => ({
          key: supplier.id,
          cells: [
            <Link key="name" href={`/materials/suppliers/${supplier.id}`} className="underline-offset-4 hover:underline">{supplier.name}</Link>,
            ("categories" in supplier ? supplier.categories : null) || "—",
            ("contact_person" in supplier ? supplier.contact_person : null) || supplier.phone || supplier.email || "—",
            displayDate(lastSupply.get(supplier.name.trim().toLowerCase())) || "—",
            <StatusPill key="status" tone="good">Active</StatusPill>,
            ...(data.access.admin ? [<AdminDelete key="delete" id={supplier.id} kind="supplier" name={supplier.name} />] : []),
          ],
        }))}
      />
    </ModuleScreen>
  );
}
