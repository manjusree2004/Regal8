import Link from "@/components/intent-link";
import { activateBaseline, approveBaseline, uploadPriceList } from "@/app/actions/procurement";
import { DataTable } from "@/components/studio-table";
import { money, qty } from "@/lib/format";
import { loadMaterialCentre } from "@/lib/materials";
import { templateNote } from "@/lib/price-template-data";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function PriceListPage({
  searchParams,
}: {
  searchParams: Promise<{ baseline?: string; notice?: string; error?: string }>;
}) {
  const query = await searchParams;
  const data = await loadMaterialCentre();
  if (!data.access.view) return <p className="text-sm text-[#6f6b64]">This account cannot open the price list.</p>;
  const supabase = await createClient();
  const lists = supabase
    ? await supabase.from("price_baselines").select("id, version, filename, status, material_count, supplier_count, created_at").order("created_at", { ascending: false })
    : { data: [], error: { message: "Supabase is not connected." } };
  const missing = lists.error && /does not exist|schema cache|could not find/i.test(lists.error.message);
  const preview = query.baseline && supabase && !missing
    ? await supabase.from("price_baseline_items").select("id, name, specification, unit, supplier_name, base_price, minimum_price, maximum_price, quantity, source_reference, row_status, row_error").eq("baseline_id", query.baseline).order("created_at")
    : { data: [], error: null };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Price list</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6f6b64]">{templateNote} Importing a workbook stores the rows here. It does not add those invoices into stock.</p>
        </div>
        <Link href="/api/materials/template" className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm">Download current workbook</Link>
      </div>
      {query.notice === "active" ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm">That price list is now the active baseline. Older lists stay available.</p> : null}
      {query.error ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">{query.error}</p> : null}
      {missing ? <p className="text-sm text-[#6f6b64]">The price list is not on the database yet. The workbook can still be downloaded.</p> : null}
      {data.access.admin && !missing ? (
        <form action={uploadPriceList} className="flex flex-wrap items-end gap-3 rounded-[22px] border border-[#e6e1d8] bg-white p-4">
          <label className="text-sm text-[#6f6b64]">
            Excel workbook (.xlsx)
            <input name="file" type="file" accept=".xlsx" required className="mt-1 block text-sm" />
          </label>
          <button className="h-11 rounded-full bg-[#1c1c1a] px-4 text-sm text-white">Upload for review</button>
        </form>
      ) : null}
      {preview.data && preview.data.length > 0 ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Review before import</h2>
            {data.access.admin ? (
              <form action={approveBaseline}>
                <input type="hidden" name="id" value={query.baseline} />
                <button className="h-10 rounded-full bg-[#c4a574] px-4 text-sm text-[#1c1c1a]">Approve rows without errors</button>
              </form>
            ) : null}
          </div>
          <DataTable
            columns={["Item", "Specification", "Supplier", "Qty", "Rate", "Lowest", "Highest", "Check"]}
            empty="No rows."
            rows={preview.data.map((row) => ({
              key: row.id,
              cells: [
                row.name,
                row.specification || "—",
                row.supplier_name || "—",
                row.quantity != null ? qty(Number(row.quantity)) : "—",
                row.base_price != null ? money(Number(row.base_price)) : "—",
                row.minimum_price != null ? money(Number(row.minimum_price)) : "—",
                row.maximum_price != null ? money(Number(row.maximum_price)) : "—",
                row.row_error || row.row_status,
              ],
            }))}
          />
        </div>
      ) : null}
      <DataTable
        columns={["Version", "File", "Materials", "Suppliers", "Status", ""]}
        empty={missing ? "Versions will appear after the database update." : "No price list has been uploaded."}
        rows={(lists.data ?? []).map((list) => ({
          key: list.id,
          cells: [
            list.version,
            list.filename || "—",
            String(list.material_count),
            String(list.supplier_count),
            list.status,
            list.status === "active" ? "Active" : (
              <span key={list.id} className="flex gap-3">
                <Link href={`/materials/prices?baseline=${list.id}`} className="underline-offset-4 hover:underline">Review</Link>
                {data.access.admin && list.status !== "review" ? (
                  <form action={activateBaseline}>
                    <input type="hidden" name="id" value={list.id} />
                    <button className="underline-offset-4 hover:underline">Make active</button>
                  </form>
                ) : null}
              </span>
            ),
          ],
        }))}
      />
    </section>
  );
}
