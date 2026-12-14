import Link from "@/components/intent-link";
import { AdminDelete } from "@/components/admin-delete";
import { GoldButton, StageHead, StatusPill } from "@/components/materials-kit";
import { DataTable } from "@/components/studio-table";
import { loadMaterialCentre } from "@/lib/materials";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function SuppliersPage() {
  const data = await loadMaterialCentre();
  if (!data.access.suppliers) {
    return <p className="text-sm text-[#6f6b64]">Supplier details are hidden for this account.</p>;
  }
  const supabase = data.access.session.signedIn ? await createClient() : null;
  const full = supabase
    ? await supabase.from("suppliers").select("id, name, phone, email, notes, contact_person, address, categories").eq("active", true).order("name")
    : { data: [], error: null };
  const basic = full.error && /contact_person|address|categories/i.test(full.error.message) && supabase
    ? await supabase.from("suppliers").select("id, name, phone, email, notes").eq("active", true).order("name")
    : null;
  const rows = basic?.data ?? full.data;
  const error = basic ? basic.error : full.error;

  return (
    <section>
      <StageHead
        step="03  Suppliers"
        title="Suppliers"
        note="Companies the studio buys from. A later price does not erase the rates already recorded."
        action={data.access.admin ? <GoldButton href="/materials/suppliers/new">Add supplier</GoldButton> : null}
      />
      {error ? <p className="mt-4 text-sm text-[#8a4032]">{error.message}</p> : null}
      <div className="mt-5">
        <DataTable
          columns={["Supplier", "Category", "Contact", "Phone", "Status", ...(data.access.admin ? ["Delete"] : [])]}
          empty="No suppliers have been saved."
          rows={(rows ?? []).map((supplier) => ({
            key: supplier.id,
            cells: [
              <Link key="name" href={`/materials/suppliers/${supplier.id}`} className="underline-offset-4 hover:underline">{supplier.name}</Link>,
              ("categories" in supplier ? supplier.categories : null) || "—",
              ("contact_person" in supplier ? supplier.contact_person : null) || supplier.email || "—",
              supplier.phone || "—",
              <StatusPill key="status" tone="good">Active</StatusPill>,
              ...(data.access.admin ? [<AdminDelete key="delete" id={supplier.id} kind="supplier" name={supplier.name} />] : []),
            ],
          }))}
        />
      </div>
      <Link href="/materials" className="mt-5 inline-block text-sm underline-offset-4 hover:underline">Back to materials</Link>
    </section>
  );
}
