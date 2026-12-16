import { FileButton } from "@/components/file-button";
import { activateBaseline, approveBaseline, uploadPriceList } from "@/app/actions/procurement";
import { ModuleScreen, StagePanel, StatusPill } from "@/components/materials-kit";
import { DataTable } from "@/components/studio-table";
import { displayDate, money, qty } from "@/lib/format";
import { loadMaterialGate } from "@/lib/materials";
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
  const access = await loadMaterialGate();
  if (!access.view) return <p className="text-sm text-[#6f6b64]">This account cannot open the price list.</p>;
  const supabase = await createClient();
  const lists = supabase
    ? await supabase.from("price_baselines").select("id, version, filename, status, material_count, supplier_count, created_at").order("created_at", { ascending: false })
    : { data: [], error: { message: "Supabase is not connected." } };
  const missing = lists.error && /does not exist|schema cache|could not find/i.test(lists.error.message);
  const preview = query.baseline && supabase && !missing
    ? await supabase.from("price_baseline_items").select("id, name, specification, unit, supplier_name, base_price, minimum_price, maximum_price, quantity, source_reference, row_status, row_error").eq("baseline_id", query.baseline).order("created_at")
    : { data: [], error: null };

  return (
    <ModuleScreen
      step={8}
      title="Price List Upload (Excel) & Version Control"
      crumb={[{ href: "/materials", label: "Materials" }, { label: "Price Database" }]}
      heading="Material Price Database"
      note="Upload the approved Excel price list to update base prices and benchmarks."
      action={access.admin && !missing ? (
        <label htmlFor="price-file" className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-full bg-[#c6a36a] px-4 text-sm font-medium text-[#1c1c1a]">
          <span aria-hidden>+</span>
          Upload Excel Price List
        </label>
      ) : null}
      extra={<FileButton href="/api/materials/template" className="inline-flex h-10 items-center rounded-full border border-[#e7e0d4] px-4 text-sm">Download workbook</FileButton>}
    >
      {query.notice === "active" ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm">That price list is now the active baseline. Older lists stay available.</p> : null}
      {query.error ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">{query.error}</p> : null}
      {missing ? <p className="text-sm text-[#6f6b64]">The price list is not on the database yet. The workbook can still be downloaded.</p> : null}
      {access.admin && !missing ? (
        <form action={uploadPriceList} className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="grid min-h-44 place-items-center rounded-2xl border border-dashed border-[#d9c7a6] bg-[rgba(255,255,255,0.2)] px-6 py-8 text-center text-sm text-[#6f6b64]">
            <label htmlFor="price-file" className="cursor-pointer">
              <span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-xl bg-[#e7f6ee] text-lg text-[#217a45]">X</span>
              <span className="block font-medium text-[#1c1c1a]">Drag & drop your Excel file here</span>
              <span className="mt-1 block">or click to browse</span>
              <span className="mt-2 block text-xs">(.xlsx, .xls)</span>
            </label>
            <input id="price-file" name="file" type="file" accept=".xlsx,.xls" required className="sr-only" />
            <button className="mt-4 h-10 rounded-full bg-[#1c1c1a] px-4 text-sm text-white">Upload for review</button>
          </div>
          <div>
            <h3 className="mb-3 text-sm font-semibold">Version History</h3>
            <DataTable
              columns={["Version", "File Name", "Materials", "Suppliers", "Uploaded On", "Status"]}
              empty="No price list has been uploaded."
              rows={(lists.data ?? []).map((list) => ({
                key: list.id,
                href: `/materials/prices?baseline=${list.id}`,
                cells: [
                  list.version,
                  list.filename || "—",
                  String(list.material_count),
                  String(list.supplier_count),
                  displayDate(list.created_at),
                  list.status === "active" ? <StatusPill tone="good">Active</StatusPill> : <StatusPill tone="warn">{list.status === "archived" ? "Archived" : list.status}</StatusPill>,
                ],
              }))}
            />
          </div>
        </form>
      ) : (
        <DataTable
          columns={["Version", "File Name", "Materials", "Suppliers", "Uploaded On", "Status"]}
          empty={missing ? "Versions will appear after the database update." : "No price list has been uploaded."}
          rows={(lists.data ?? []).map((list) => ({
            key: list.id,
            href: `/materials/prices?baseline=${list.id}`,
            cells: [
              list.version,
              list.filename || "—",
              String(list.material_count),
              String(list.supplier_count),
              displayDate(list.created_at),
              list.status === "active" ? <StatusPill tone="good">Active</StatusPill> : <StatusPill tone="warn">{list.status === "archived" ? "Archived" : list.status}</StatusPill>,
            ],
          }))}
        />
      )}
      {preview.data && preview.data.length > 0 ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Review before import</h2>
            {access.admin ? (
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
      {(lists.data ?? []).some((list) => list.status !== "active" && list.status !== "review") ? (
        <div className="flex flex-wrap gap-3">
          {(lists.data ?? []).filter((list) => list.status !== "active" && list.status !== "review").map((list) => (
            <form key={list.id} action={activateBaseline}>
              <input type="hidden" name="id" value={list.id} />
              <button className="text-sm underline-offset-4 hover:underline">Make {list.version} active</button>
            </form>
          ))}
        </div>
      ) : null}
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
      <p className="text-xs leading-5 text-[#8a857c]">{templateNote} Importing stores the rows for review. It does not add those old invoices into stock.</p>
    </ModuleScreen>
  );
}
