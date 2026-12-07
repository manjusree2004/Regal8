import Link from "@/components/intent-link";
import { notFound } from "next/navigation";
import { deleteMaterial } from "@/app/actions/materials";
import { ConfirmDelete } from "@/components/confirm-delete";
import { DataTable, SpecTable } from "@/components/studio-table";
import { money as formatMoney, qty, displayDate } from "@/lib/format";
import { isLowStock, kindLabel, loadMaterialCentre, unitLabel } from "@/lib/materials";

export const dynamic = "force-dynamic";

export default async function MaterialDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadMaterialCentre({ includeLedger: true });
  if (!data.access.session.signedIn) return <p className="text-sm text-[#6f6b64]">Sign in to open this material.</p>;
  if (!data.access.view) return <p className="text-sm text-[#6f6b64]">This account cannot open material stock.</p>;
  if (data.error) return <p className="text-sm text-[#8a4032]">{data.error}</p>;

  const item = data.items.find((row) => row.id === id);
  if (!item) notFound();
  const history = data.ledger.filter((row) => row.material_item_id === id);
  const low = isLowStock(item);
  const value = item.unit_cost === null ? null : item.available_qty * item.unit_cost;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs tracking-[0.16em] text-[#8a857c]">{item.code || "No code"}</p>
          <h1 className="mt-1 text-[32px] font-semibold tracking-[-0.03em]">{item.name}</h1>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs ${low ? "bg-[#f6e8e4] text-[#8a4032]" : "bg-[#e7f3ec] text-[#2f7d57]"}`}>
          {low ? "Low stock" : item.active ? "In stock" : "Inactive"}
        </span>
      </div>

      <div className="grid gap-3 lg:grid-cols-[220px_1fr]">
        <article className="flex flex-col items-center justify-center rounded-[22px] border border-[#e6e1d8] bg-white px-4 py-5 text-center">
          <StockDial available={item.available_qty} minimum={item.minimum_qty} low={low} />
          <p className="mt-3 text-2xl font-semibold tracking-[-0.03em]">{qty(item.available_qty)}</p>
          <p className="text-xs text-[#8a857c]">{unitLabel(item.unit)} on hand</p>
          <p className="mt-2 text-xs text-[#6f6b64]">Minimum {qty(item.minimum_qty)}</p>
        </article>
        <SpecTable
          rows={[
            { label: "Category", value: item.category || "Not set" },
            { label: "Unit", value: unitLabel(item.unit) },
            { label: "On hand", value: `${qty(item.available_qty)} ${unitLabel(item.unit)}` },
            { label: "Minimum", value: qty(item.minimum_qty) },
            { label: "Storage", value: item.storage_location || "Not set" },
            { label: "Unit price", value: item.unit_cost === null ? "Not priced" : formatMoney(item.unit_cost) },
            { label: "Stock value", value: value === null ? "Not priced" : formatMoney(value) },
            ...(data.access.suppliers ? [{ label: "Supplier", value: item.supplier_name || "None" }] : []),
            { label: "Description", value: item.notes || "" },
            { label: "Specification", value: item.specification || "" },
          ]}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {data.access.admin ? <Action href={`/materials/${item.id}/edit`} label="Edit" /> : null}
        {data.access.record ? <Action href={`/materials/receive?material=${item.id}`} label="Receive" /> : null}
        {data.access.record ? <Action href={`/materials/issue?material=${item.id}`} label="Issue" /> : null}
        {data.access.record ? <Action href={`/materials/return?material=${item.id}`} label="Return" /> : null}
        {data.access.record ? <Action href={`/materials/loss?material=${item.id}`} label="Damage or waste" /> : null}
        <Action href="/materials" label="All materials" />
      </div>
      {data.access.admin ? (
        <ConfirmDelete action={deleteMaterial} id={item.id} confirmText={`Remove ${item.name}? This cannot be undone. Stock history must be empty.`} />
      ) : null}

      <div>
        <h2 className="mb-3 text-lg font-semibold">Transaction history</h2>
        <DataTable
          columns={["Date", "Movement", "Quantity", "Project", "Recorded by", "Amount"]}
          empty="No receipts, issues, or losses have been saved for this material."
          rows={history.map((row) => ({
            key: row.id,
            cells: [
              displayDate(row.txn_date),
              kindLabel(row.kind),
              `${qty(row.quantity)} ${unitLabel(row.unit)}`,
              row.project_id ? <Link href={`/projects/${row.project_id}`}>{row.project_name || "Project"}</Link> : "Store",
              row.actor_name || "—",
              row.amount === null ? "—" : formatMoney(row.amount),
            ],
          }))}
        />
      </div>
    </section>
  );
}

function Action({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="inline-flex h-10 items-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm">
      {label}
    </Link>
  );
}

function StockDial({ available, minimum, low }: { available: number; minimum: number; low: boolean }) {
  const target = minimum > 0 ? minimum : available > 0 ? available : 1;
  const ratio = Math.max(0, Math.min(available / target, 1));
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const color = low ? "#8a4032" : "#2f7d57";
  return (
    <svg viewBox="0 0 88 88" className="h-28 w-28" aria-hidden="true">
      <circle cx="44" cy="44" r={radius} fill="none" stroke="#e4ddd2" strokeWidth="8" />
      {ratio > 0 ? (
        <circle
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${circumference * ratio} ${circumference}`}
          transform="rotate(-90 44 44)"
        />
      ) : null}
    </svg>
  );
}
