import Link from "@/components/intent-link";
import { saveSupplier } from "@/app/actions/materials";
import { Field, RecordForm } from "@/components/record-form";
import { DataTable } from "@/components/studio-table";
import { money, qty } from "@/lib/format";
import { loadMaterialCentre } from "@/lib/materials";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function SupplierPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadMaterialCentre({ includeStock: false, includeProjects: false, includeSuppliers: false, includeSettings: false });
  if (!data.access.suppliers) return <p className="text-sm text-[#6f6b64]">Supplier details are hidden for this account.</p>;
  const supabase = await createClient();
  if (!supabase) return <p className="text-sm text-[#6f6b64]">Supabase is not connected.</p>;
  const full = await supabase.from("suppliers").select("id, name, phone, email, notes, contact_person, address, categories").eq("id", id).maybeSingle();
  const supplier = full.error && /contact_person|address|categories/i.test(full.error.message)
    ? await supabase.from("suppliers").select("id, name, phone, email, notes").eq("id", id).maybeSingle()
    : full;
  if (!supplier.data) return <p className="text-sm text-[#6f6b64]">That supplier was not found.</p>;
  const row = supplier.data as {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    notes: string | null;
    contact_person?: string | null;
    address?: string | null;
    categories?: string | null;
  };
  const history = data.access.money
    ? await supabase.from("material_ledger").select("id, txn_date, material_name, quantity, unit, unit_cost, reference").eq("supplier_name", row.name).order("txn_date", { ascending: false }).limit(40)
    : { data: [], error: null };

  return (
    <section className="space-y-5">
      <div>
        <Link href="/materials/suppliers" className="text-sm text-[#6f6b64] underline-offset-4 hover:underline">Suppliers</Link>
        <h1 className="mt-2 text-[32px] font-semibold tracking-[-0.03em]">{row.name}</h1>
        <p className="mt-2 text-sm text-[#6f6b64]">{[row.categories, row.address].filter(Boolean).join(" · ") || "No address or category saved."}</p>
      </div>
      {data.access.admin ? (
        <RecordForm title="Supplier details" description="Changing the latest contact does not change prices already recorded." action={saveSupplier}>
          <input type="hidden" name="id" value={row.id} />
          <Field label="Name" name="name" required defaultValue={row.name} />
          <Field label="Contact person" name="contact" defaultValue={row.contact_person ?? ""} />
          <Field label="Phone" name="phone" defaultValue={row.phone ?? ""} />
          <Field label="Email" name="email" type="email" defaultValue={row.email ?? ""} />
          <Field label="Address" name="address" defaultValue={row.address ?? ""} />
          <Field label="Categories" name="categories" defaultValue={row.categories ?? ""} />
          <Field label="Notes" name="notes" defaultValue={row.notes ?? ""} />
        </RecordForm>
      ) : null}
      {data.access.money ? (
        <DataTable
          columns={["Date", "Material", "Quantity", "Rate", "Reference"]}
          empty="No purchases from this supplier are in the store ledger yet."
          rows={(history.data ?? []).map((item) => ({
            key: item.id,
            cells: [
              item.txn_date,
              item.material_name,
              `${qty(Number(item.quantity))} ${item.unit}`,
              item.unit_cost == null ? "—" : money(Number(item.unit_cost)),
              item.reference || "—",
            ],
          }))}
        />
      ) : null}
    </section>
  );
}
