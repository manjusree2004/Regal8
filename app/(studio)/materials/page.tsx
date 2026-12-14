import Link from "@/components/intent-link";
import { adjustMaterial, issueMaterial, receiveMaterial, recordLoss, returnMaterial } from "@/app/actions/materials";
import { AdminDelete } from "@/components/admin-delete";
import { MaterialProjects } from "@/components/material-projects";
import { MovementForm } from "@/components/movement-form";
import { ActionMenu, ModuleBar } from "@/components/module-nav";
import { DataTable } from "@/components/studio-table";
import { isLowStock, loadMaterialCentre, unitLabel } from "@/lib/materials";
import { increasePercent } from "@/lib/price-template-data";
import { money, qty } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function MaterialsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; stock?: string; record?: string; project?: string }>;
}) {
  const filters = await searchParams;
  const record = ["receive", "issue", "return", "loss", "adjust"].includes(filters.record ?? "") ? filters.record! : "";
  const data = await loadMaterialCentre({ ...filters, includeLedger: true });
  const { access } = data;
  const choices = data.catalog.map((item) => ({
    id: item.id,
    label: `${item.name} · ${qty(item.available_qty)} ${unitLabel(item.unit)} on hand`,
  }));

  if (!access.session.configured) return <Blocked title="Materials" body="Supabase is not connected. Stock will appear here after the database is connected." />;
  if (!access.session.signedIn) return <Blocked title="Materials" body="Sign in to open studio stock." />;
  if (!access.view) return <Blocked title="Materials" body="Material stock, prices, and suppliers are internal. This account cannot open them." />;

  const stockValue = data.items.reduce((sum, item) => sum + item.available_qty * (item.unit_cost ?? 0), 0);
  const priced = data.items.some((item) => item.unit_cost !== null);
  const recent = data.ledger.filter((row) => row.kind === "receipt").slice(0, 5);
  const spreads = new Map<string, number[]>();
  for (const row of data.ledger) {
    if (row.kind !== "receipt" || row.unit_cost === null || row.unit_cost <= 0) continue;
    const key = `${row.material_name}|${row.unit}`;
    const prices = spreads.get(key) ?? [];
    if (!prices.includes(row.unit_cost)) prices.push(row.unit_cost);
    spreads.set(key, prices);
  }
  const alerts = [...spreads.entries()].flatMap(([key, prices]) => {
    if (prices.length < 2) return [];
    const lowest = Math.min(...prices);
    const highest = Math.max(...prices);
    const increase = increasePercent(lowest, highest);
    if (increase === null || increase <= 0) return [];
    return [{ name: key.split("|")[0], increase, lowest, highest }];
  }).sort((a, b) => b.increase - a.increase).slice(0, 5);

  return (
    <section className="space-y-4">
      <ModuleBar title="Materials" note="Add a material once. When it arrives, receive stock into that material. Issue, return, and waste stay under More.">
        {access.admin ? (
          <Link href="/materials/new" className="inline-flex h-11 items-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white">
            Add material
          </Link>
        ) : null}
        {access.record ? (
          <Link href="/materials?record=receive" className="inline-flex h-11 items-center rounded-full bg-[#2f7d57] px-4 text-sm text-white">
            Receive stock
          </Link>
        ) : null}
        {access.record ? (
          <ActionMenu
            label="More"
            items={[
              { href: "/materials?record=issue", label: "Issue to a project" },
              { href: "/materials?record=return", label: "Return from a project" },
              { href: "/materials?record=loss", label: "Damage or waste" },
              ...(access.admin ? [{ href: "/materials?record=adjust", label: "Adjust stock" }] : []),
              { href: "/materials/suppliers", label: "Suppliers" },
              { href: "/materials/consumption", label: "Project use" },
            ]}
          />
        ) : null}
      </ModuleBar>
      {record && access.record ? (
        <div id="record-form">
          {record === "receive" ? (
            <MovementForm title="Receive stock" description="Choose a material that is already in the list, then enter how much arrived." action={receiveMaterial} categories={data.categories} suppliers={data.suppliers} materials={choices} />
          ) : null}
          {record === "issue" ? (
            <MovementForm title="Issue to a project" description="Choose the material and the project, then enter how much left the store." action={issueMaterial} categories={data.categories} suppliers={data.suppliers} materials={choices} projects={data.projects} presetProject={filters.project} showProject />
          ) : null}
          {record === "return" ? (
            <MovementForm title="Return from a project" description="Choose the material coming back and the project it left." action={returnMaterial} categories={data.categories} suppliers={data.suppliers} materials={choices} projects={data.projects} presetProject={filters.project} showProject />
          ) : null}
          {record === "loss" ? (
            <MovementForm title="Damage or waste" description="Choose the material and say whether it was damaged or wasted." action={recordLoss} categories={data.categories} suppliers={data.suppliers} materials={choices} projects={data.projects} showProject showKind />
          ) : null}
          {record === "adjust" && access.admin ? (
            <MovementForm title="Adjust stock" description="Choose the material and correct the quantity. Use a minus to reduce it." action={adjustMaterial} categories={data.categories} suppliers={data.suppliers} materials={choices} allowNegative />
          ) : null}
          {record === "adjust" && !access.admin ? <p className="text-sm text-[#6f6b64]">Only an admin can adjust stock.</p> : null}
        </div>
      ) : null}
      {data.error ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">{data.error}</p> : null}

      <MaterialProjects />

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Stat label="Total materials" value={String(data.catalog.length)} />
        {access.money ? <Stat label="Inventory value" value={priced ? money(stockValue) : "No priced stock"} /> : <Stat label="Inventory value" value="Hidden" />}
        <Stat label="Low stock" value={String(data.lowCount)} href="/materials?stock=low" />
        <Stat label="Active suppliers" value={access.suppliers ? String(data.suppliers.length) : "Hidden"} href="/materials/suppliers" />
      </div>
      <div className="flex flex-wrap gap-2">
        {access.admin ? <Link href="/materials/new" className="inline-flex h-10 items-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm">Add material</Link> : null}
        {access.admin ? <Link href="/materials/suppliers/new" className="inline-flex h-10 items-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm">Add supplier</Link> : null}
        {access.record ? <Link href="/materials/purchases" className="inline-flex h-10 items-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm">New purchase</Link> : null}
        {access.record ? <Link href="/materials?record=issue" className="inline-flex h-10 items-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm">Issue material</Link> : null}
        {access.admin ? <Link href="/materials/prices" className="inline-flex h-10 items-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm">Upload price list</Link> : null}
      </div>
      {access.money ? (
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="rounded-[22px] border border-[#e6e1d8] bg-white p-4">
            <h2 className="text-sm font-semibold">Recent purchases</h2>
            {recent.length === 0 ? <p className="mt-2 text-sm text-[#6f6b64]">No receipts yet.</p> : (
              <ul className="mt-2 space-y-2 text-sm">
                {recent.map((row) => (
                  <li key={row.id} className="flex justify-between gap-3">
                    <span>{row.material_name}</span>
                    <span className="text-[#6f6b64]">{row.txn_date} · {row.unit_cost === null ? "—" : money(row.unit_cost)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-[22px] border border-[#e6e1d8] bg-white p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold">Price alerts</h2>
              <Link href="/materials/benchmark" className="text-sm underline-offset-4 hover:underline">Benchmark</Link>
            </div>
            {alerts.length === 0 ? <p className="mt-2 text-sm text-[#6f6b64]">No material has two different purchase rates yet.</p> : (
              <ul className="mt-2 space-y-2 text-sm">
                {alerts.map((alert) => (
                  <li key={alert.name} className="flex justify-between gap-3">
                    <span>{alert.name}</span>
                    <span className="text-[#8a4032]">{alert.increase.toFixed(2)}% · {money(alert.lowest)} to {money(alert.highest)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}

      <form action="/materials" className="grid gap-3 rounded-[22px] border border-[#e6e1d8] bg-white p-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.4fr_auto] lg:items-end">
        {record ? <input type="hidden" name="record" value={record} /> : null}
        <label className="text-sm text-[#6f6b64]">
          Category
          <select name="category" defaultValue={filters.category ?? ""} className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]">
            <option value="">All categories</option>
            {data.categories.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
        </label>
        <label className="text-sm text-[#6f6b64]">
          Stock
          <select name="stock" defaultValue={filters.stock === "low" ? "low" : ""} className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]">
            <option value="">All stock</option>
            <option value="low">Low stock</option>
          </select>
        </label>
        <label className="text-sm text-[#6f6b64] sm:col-span-2 lg:col-span-1">
          Search
          <input name="q" defaultValue={filters.q ?? ""} placeholder="Name, code, location" className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]" />
        </label>
        <button className="h-11 rounded-full bg-[#1c1c1a] px-5 text-sm text-white">Search</button>
      </form>

      <DataTable
        columns={["Material", "Category", "Location", "On hand", "Status", ...(access.money ? ["Value"] : []), ...(access.admin ? ["Delete"] : [])]}
        empty={data.error ? "Materials could not be read." : "No materials match. Add one, then receive stock into it."}
        rows={data.items.map((item) => ({
          key: item.id,
          href: `/materials/${item.id}`,
          cells: [
            item.name,
            item.category || "—",
            item.storage_location || "—",
            `${qty(item.available_qty)} ${unitLabel(item.unit)}`,
            isLowStock(item) ? <span className="text-[#8a4032]">Low</span> : <span className="text-[#2f7d57]">In stock</span>,
            ...(access.money ? [item.unit_cost === null ? "—" : money(item.available_qty * item.unit_cost)] : []),
            ...(access.admin ? [<AdminDelete key="delete" id={item.id} kind="material" name={item.name} />] : []),
          ],
        }))}
      />
    </section>
  );
}

function Stat({ label, value, href }: { label: string; value: string; href?: string }) {
  const className = "rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3";
  const body = (
    <>
      <span className="block text-xs text-[#8a857c]">{label}</span>
      <span className="mt-1 block text-lg font-semibold">{value}</span>
    </>
  );
  return href ? <Link href={href} className={className}>{body}</Link> : <div className={className}>{body}</div>;
}

function Blocked({ title, body }: { title: string; body: string }) {
  return (
    <section>
      <h1 className="text-[32px] font-semibold tracking-[-0.03em]">{title}</h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-[#6f6b64]">{body}</p>
    </section>
  );
}
