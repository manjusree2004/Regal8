import { adjustMaterial, issueMaterial, receiveMaterial, recordLoss, returnMaterial } from "@/app/actions/materials";
import { AdminDelete } from "@/components/admin-delete";
import { MaterialProjects } from "@/components/material-projects";
import { MovementForm } from "@/components/movement-form";
import { StockDonut } from "@/components/materials-charts";
import { ModuleScreen, OutlineButton, StagePanel, StatCard, StatusPill } from "@/components/materials-kit";
import { studioToday } from "@/lib/today";
import { ActionMenu } from "@/components/module-nav";
import { DataTable } from "@/components/studio-table";
import { isLowStock, loadMaterialCentre, unitLabel } from "@/lib/materials";
import { increasePercent } from "@/lib/price-template-data";
import { displayDate, money, qty } from "@/lib/format";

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

  const stockValue = data.catalog.reduce((sum, item) => sum + item.available_qty * (item.unit_cost ?? 0), 0);
  const priced = data.catalog.some((item) => item.unit_cost !== null);
  const recent = data.ledger.filter((row) => row.kind === "receipt").slice(0, 5);
  const spreads = new Map<string, number[]>();
  for (const row of data.ledger) {
    if (row.kind !== "receipt" || row.unit_cost === null || row.unit_cost <= 0) continue;
    const key = `${row.material_name}|${row.unit}`;
    const prices = spreads.get(key) ?? [];
    if (!prices.includes(row.unit_cost)) prices.push(row.unit_cost);
    spreads.set(key, prices);
  }
  const activeItems = data.catalog.filter((item) => item.active);
  const outCount = activeItems.filter((item) => item.available_qty <= 0).length;
  const lowOnly = activeItems.filter((item) => item.available_qty > 0 && item.available_qty <= item.minimum_qty).length;
  const inCount = activeItems.filter((item) => item.available_qty > item.minimum_qty).length;
  const inactiveCount = data.catalog.length - activeItems.length;
  const alerts = [...spreads.entries()].flatMap(([key, prices]) => {
    if (prices.length < 2) return [];
    const lowest = Math.min(...prices);
    const highest = Math.max(...prices);
    const increase = increasePercent(lowest, highest);
    if (increase === null || increase <= 0) return [];
    return [{ name: key.split("|")[0], increase, lowest, highest }];
  }).sort((a, b) => b.increase - a.increase).slice(0, 5);

  const todayLabel = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date(`${studioToday()}T12:00:00`));

  return (
    <>
    <ModuleScreen
      step={1}
      title="Materials"
      crumb={[{ label: "Materials" }]}
      heading="Materials"
      note="Overview of materials, stock, purchases and project usage."
      extra={<span className="inline-flex h-10 items-center rounded-full border border-[#e7e0d4] px-3 text-sm text-[#6f6b64]">{todayLabel}</span>}
    >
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

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total Materials" value={String(data.catalog.length)} />
        <StatCard label="Inventory Value" value={access.money ? (priced ? money(stockValue) : "—") : "Hidden"} />
        <StatCard label="Low Stock Items" value={String(data.lowCount)} tone="bad" />
        <StatCard label="Active Suppliers" value={access.suppliers ? String(data.suppliers.length) : "—"} tone="good" />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <StagePanel title="Stock Status">
          <StockDonut slices={[
            { name: "In Stock", value: inCount },
            { name: "Low Stock", value: lowOnly },
            { name: "Out of Stock", value: outCount },
            { name: "Inactive", value: inactiveCount },
          ]} />
        </StagePanel>
        <StagePanel title="Recent Purchases">
          {recent.length === 0 ? <p className="text-sm text-[#6f6b64]">No receipts yet.</p> : (
            <ul className="space-y-4 text-sm">
              {recent.slice(0, 3).map((row) => (
                <li key={row.id} className="flex items-start justify-between gap-3">
                  <span>
                    <span className="block font-medium">{row.material_name}</span>
                    <span className="text-xs text-[#8a857c]">{displayDate(row.txn_date)}</span>
                  </span>
                  <span className="text-right">
                    <span className="block">{qty(row.quantity)} {unitLabel(row.unit)}</span>
                    <span className="text-xs text-[#6f6b64]">{access.money && row.amount !== null ? money(row.amount) : ""}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </StagePanel>
        <StagePanel title="Price Alerts">
          {!access.money ? <p className="text-sm text-[#6f6b64]">Prices are hidden for this account.</p> : alerts.length === 0 ? <p className="text-sm text-[#6f6b64]">No material has two rates yet.</p> : (
            <ul className="space-y-3 text-sm">
              {alerts.slice(0, 4).map((alert) => (
                <li key={alert.name} className="flex items-center justify-between gap-3">
                  <span className="font-medium text-[#c4554a]">↑ {alert.name}</span>
                  <span className="text-[#c4554a]">+{alert.increase.toFixed(2)}% vs. lowest rate</span>
                </li>
              ))}
            </ul>
          )}
        </StagePanel>
        <StagePanel title="Quick Actions">
          <div className="grid gap-2 sm:grid-cols-2">
            {access.admin ? <OutlineButton href="/materials/new">Add Material</OutlineButton> : null}
            {access.record ? <OutlineButton href="/materials/purchases">New Purchase</OutlineButton> : null}
            {access.record ? <OutlineButton href="/materials?record=issue">Issue to Project</OutlineButton> : null}
            {access.admin ? <OutlineButton href="/materials/prices">Upload Price List</OutlineButton> : null}
          </div>
          {access.record ? (
            <div className="mt-3">
              <ActionMenu
                label="More"
                items={[
                  { href: "/materials?record=receive", label: "Receive stock" },
                  { href: "/materials?record=return", label: "Return from a project" },
                  { href: "/materials?record=loss", label: "Damage or waste" },
                  ...(access.admin ? [{ href: "/materials?record=adjust", label: "Adjust stock" }] : []),
                ]}
              />
            </div>
          ) : null}
        </StagePanel>
      </div>
    </ModuleScreen>
    <div className="mt-4 space-y-4">
      <MaterialProjects />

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
            !item.active ? <StatusPill tone="muted">Inactive</StatusPill> : item.available_qty <= 0 ? <StatusPill tone="bad">Out</StatusPill> : isLowStock(item) ? <StatusPill tone="warn">Low</StatusPill> : <StatusPill tone="good">In stock</StatusPill>,
            ...(access.money ? [item.unit_cost === null ? "—" : money(item.available_qty * item.unit_cost)] : []),
            ...(access.admin ? [<AdminDelete key="delete" id={item.id} kind="material" name={item.name} />] : []),
          ],
        }))}
      />
    </div>
    </>
  );
}

function Blocked({ title, body }: { title: string; body: string }) {
  return (
    <section>
      <h1 className="text-[32px] font-semibold tracking-[-0.03em]">{title}</h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-[#6f6b64]">{body}</p>
    </section>
  );
}
