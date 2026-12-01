import Link from "@/components/intent-link";
import { notFound } from "next/navigation";
import { deleteMaterial } from "@/app/actions/materials";
import { ConfirmDelete } from "@/components/confirm-delete";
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

  return (
    <section className="space-y-4">
      <p className="text-xs tracking-[0.16em] text-[#8a857c]">{item.code}</p>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-[32px] font-semibold tracking-[-0.03em]">{item.name}</h1>
        {isLowStock(item) ? <span className="rounded-full bg-[#f6e8e4] px-3 py-1 text-xs text-[#8a4032]">Low stock</span> : null}
      </div>
      <p className="text-sm leading-6 text-[#6f6b64]">
        {qty(item.available_qty)} {unitLabel(item.unit)} available. Minimum {qty(item.minimum_qty)}.
        {item.category ? ` ${item.category}.` : ""}
        {item.storage_location ? ` Stored in ${item.storage_location}.` : ""}
        {item.unit_cost !== null ? ` ${formatMoney(item.unit_cost)} each. Stock value ${formatMoney(item.available_qty * item.unit_cost)}.` : ""}
        {data.access.suppliers && item.supplier_name ? ` Supplier: ${item.supplier_name}.` : ""}
      </p>
      {item.notes ? <p className="text-sm leading-6">{item.notes}</p> : null}
      {item.specification ? <p className="text-sm leading-6 text-[#6f6b64]">{item.specification}</p> : null}

      <div className="flex flex-wrap gap-3 text-sm">
        {data.access.admin ? <Link href={`/materials/${item.id}/edit`} className="underline-offset-4 hover:underline">Edit</Link> : null}
        {data.access.record ? <Link href={`/materials/receive?material=${item.id}`} className="underline-offset-4 hover:underline">Receive</Link> : null}
        {data.access.record ? <Link href={`/materials/issue?material=${item.id}`} className="underline-offset-4 hover:underline">Issue</Link> : null}
        {data.access.record ? <Link href={`/materials/return?material=${item.id}`} className="underline-offset-4 hover:underline">Return</Link> : null}
        {data.access.record ? <Link href={`/materials/loss?material=${item.id}`} className="underline-offset-4 hover:underline">Damage or waste</Link> : null}
        <Link href="/materials" className="underline-offset-4 hover:underline">All materials</Link>
      </div>
      {data.access.admin ? (
        <ConfirmDelete action={deleteMaterial} id={item.id} confirmText={`Remove ${item.name}? This cannot be undone. Stock history must be empty.`} />
      ) : null}

      <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
        <h2 className="text-lg font-semibold">Transaction history</h2>
        {history.length === 0 ? (
          <p className="mt-3 text-sm text-[#8a857c]">No receipts, issues, or losses have been saved for this material.</p>
        ) : (
          <ul className="mt-3 divide-y divide-[#f0ece6]">
            {history.map((row) => (
              <li key={row.id} className="py-3 text-sm">
                <span className="font-medium">{kindLabel(row.kind)}</span>
                <span className="text-[#6f6b64]">
                  {" "}· {qty(row.quantity)} {unitLabel(row.unit)} · {displayDate(row.txn_date)}
                  {row.project_name ? ` · ${row.project_name}` : ""}
                  {row.actor_name ? ` · ${row.actor_name}` : ""}
                  {row.amount !== null ? ` · ${formatMoney(row.amount)}` : ""}
                  {data.access.suppliers && row.supplier_name ? ` · ${row.supplier_name}` : ""}
                </span>
                {row.project_id ? (
                  <Link href={`/projects/${row.project_id}`} className="mt-1 block text-[#6f6b64] underline-offset-4 hover:underline">
                    Open project
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </article>
    </section>
  );
}

