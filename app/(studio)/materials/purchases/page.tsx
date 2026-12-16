import { savePurchase } from "@/app/actions/procurement";
import { GoldButton, ModuleScreen } from "@/components/materials-kit";
import { PurchaseForm } from "@/components/purchase-form";
import { DataTable } from "@/components/studio-table";
import { displayDate } from "@/lib/format";
import { loadMaterialCentre } from "@/lib/materials";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function PurchasesPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const query = await searchParams;
  const data = await loadMaterialCentre();
  if (!data.access.view) return <p className="text-sm text-[#6f6b64]">This account cannot open purchases.</p>;
  const supabase = await createClient();
  const [purchases, vat] = supabase
    ? await Promise.all([
        supabase.from("purchases").select("id, invoice_no, purchase_date, status, tax, supplier_id, suppliers(name)").order("purchase_date", { ascending: false }).limit(40),
        supabase.from("company_settings").select("vat_rate").eq("id", 1).maybeSingle(),
      ])
    : [{ data: [], error: { message: "Supabase is not connected." } }, { data: null, error: null }];
  const vatRate = Number(vat.data?.vat_rate ?? 0);
  const missing = purchases.error && /does not exist|schema cache|could not find/i.test(purchases.error.message);

  return (
    <ModuleScreen
      step={4}
      title="Purchases / Stock Inward"
      crumb={[{ href: "/materials", label: "Materials" }, { label: "Purchases" }]}
      heading="Material Purchase (Stock Inward)"
      note="Record material purchases and update inventory."
      action={data.access.record ? <GoldButton href="#new-purchase">New Purchase</GoldButton> : null}
    >
      {query.notice === "saved" ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm">The purchase was saved and the stock was received once.</p> : null}
      {data.access.record ? (
        <div id="new-purchase">
          <PurchaseForm
            action={savePurchase}
            suppliers={data.suppliers.map((supplier) => ({ id: supplier.id, label: supplier.name }))}
            materials={data.catalog.map((item) => ({ id: item.id, label: item.specification ? `${item.name} · ${item.specification}` : item.name }))}
            units={data.units}
            vatRate={Number.isFinite(vatRate) ? vatRate : 0}
            projects={data.projects.map((project) => ({ id: project.id, label: project.name }))}
          />
        </div>
      ) : null}
      {missing ? <p className="text-sm text-[#6f6b64]">Purchase invoices are not on the database yet. Receive stock on the overview still updates the store.</p> : null}
      {purchases.error && !missing ? <p className="text-sm text-[#8a4032]">{purchases.error.message}</p> : null}
      <DataTable
        columns={["Date", "Supplier", "Invoice", "Status"]}
        empty="No purchases have been saved."
        rows={(purchases.data ?? []).map((purchase) => {
          const supplier = purchase.suppliers as { name?: string } | { name?: string }[] | null;
          const name = Array.isArray(supplier) ? supplier[0]?.name : supplier?.name;
          return {
            key: purchase.id,
            cells: [displayDate(purchase.purchase_date), name || "—", purchase.invoice_no || "—", purchase.status],
          };
        })}
      />
    </ModuleScreen>
  );
}
