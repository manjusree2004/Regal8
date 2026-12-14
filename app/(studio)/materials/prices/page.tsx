import Link from "@/components/intent-link";
import { activateBaseline, approveBaseline, uploadPriceList } from "@/app/actions/procurement";
import { GoldButton, StageHead, StagePanel } from "@/components/materials-kit";
import { DataTable } from "@/components/studio-table";
import { money, qty } from "@/lib/format";
import { loadMaterialCentre } from "@/lib/materials";
import { increasePercent, purchaseLines, reportExceptions, templateNote, variationLines } from "@/lib/price-template-data";
import { unitLabel } from "@/lib/materials";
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
      <StageHead
        step="08  Price list"
        title="Price list"
        note={`${templateNote} Importing stores the rows for review. It does not add those old invoices into stock.`}
        action={<GoldButton href="/api/materials/template">Download workbook</GoldButton>}
      />
      <StagePanel title="Materials and values from the attached image and procurement report">
        <DataTable
          columns={["Item", "Supplier", "Qty", "Value"]}
          empty="No invoice lines."
          rows={purchaseLines().map((line) => ({
            key: `${line.name}-${line.source}`,
            cells: [line.name, line.supplier, `${qty(line.quantity ?? 0)} ${unitLabel(line.unit)}`, money(line.rate ?? 0)],
          }))}
        />
      </StagePanel>
      <StagePanel title="Initial price variation findings">
        <DataTable
          columns={["Item", "Lowest price", "Highest price", "Increase"]}
          empty="No ranges."
          rows={variationLines().map((line) => ({
            key: line.name,
            cells: [
              line.name,
              money(line.lowest ?? 0),
              money(line.highest ?? 0),
              line.lowest !== null && line.highest !== null ? `${increasePercent(line.lowest, line.highest)?.toFixed(2)}%` : "—",
            ],
          }))}
        />
      </StagePanel>
      <StagePanel title="Other amounts kept from the procurement report">
        <DataTable
          columns={["Document", "Pages", "Amount", "Treatment"]}
          empty="None."
          rows={reportExceptions.map((row) => ({
            key: row.document,
            cells: [
              row.document,
              row.pages || "—",
              row.amount === null ? "—" : row.other !== null ? `${money(row.amount)} and ${money(row.other)}` : money(row.amount),
              row.treatment,
            ],
          }))}
        />
      </StagePanel>
      {query.notice === "active" ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm">That price list is now the active baseline. Older lists stay available.</p> : null}
      {query.error ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">{query.error}</p> : null}
      {missing ? <p className="text-sm text-[#6f6b64]">The price list is not on the database yet. The workbook can still be downloaded.</p> : null}
      {data.access.admin && !missing ? (
        <StagePanel title="Upload the workbook">
          <form action={uploadPriceList} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-dashed border-[#c4a574] bg-[#fbf9f6] px-4 py-6">
            <label className="text-sm text-[#6f6b64]">
              <span className="block font-medium text-[#1c1c1a]">Choose the REGAL 8 workbook</span>
              <span className="mt-1 block">Price list, price history, and suppliers. .xlsx only.</span>
              <input name="file" type="file" accept=".xlsx" required className="mt-3 block text-sm" />
            </label>
            <button className="h-11 rounded-full bg-[#1c1c1a] px-4 text-sm text-white">Upload for review</button>
          </form>
        </StagePanel>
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
