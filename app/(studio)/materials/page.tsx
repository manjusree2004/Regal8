import { adjustMaterial, issueMaterial, receiveMaterial, recordLoss, returnMaterial } from "@/app/actions/materials";
import { MovementForm } from "@/components/movement-form";
import { StockDonut } from "@/components/materials-charts";
import { OutlineButton, StagePanel, StatCard } from "@/components/materials-kit";
import { studioToday } from "@/lib/today";
import { ActionMenu } from "@/components/module-nav";
import { loadMaterialCentre, unitLabel } from "@/lib/materials";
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
    <section className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs text-[#8a857c]">Materials</p>
          <h1 className="text-[32px] font-semibold tracking-[-0.04em]">Materials</h1>
          <p className="mt-1 text-sm text-[#6f6b64]">Overview of materials, stock, purchases and project usage.</p>
        </div>
        <span className="inline-flex h-10 items-center rounded-full border border-white/80 bg-[rgba(255,251,245,0.86)] px-3 text-sm text-[#6f6b64] shadow-[0_8px_22px_rgba(90,60,20,0.05)]">{todayLabel}</span>
      </div>
      {record && access.record ? (
        <div id="record-form">
          {record === "receive" ? (
            <MovementForm title="Receive stock" description="Choose a material that is already in the list, then enter how much arrived." action={receiveMaterial} categories={data.categories} units={data.units} suppliers={data.suppliers} materials={choices} />
          ) : null}
          {record === "issue" ? (
            <MovementForm title="Issue to a project" description="Choose the material and the project, then enter how much left the store." action={issueMaterial} categories={data.categories} units={data.units} suppliers={data.suppliers} materials={choices} projects={data.projects} presetProject={filters.project} showProject />
          ) : null}
          {record === "return" ? (
            <MovementForm title="Return from a project" description="Choose the material coming back and the project it left." action={returnMaterial} categories={data.categories} units={data.units} suppliers={data.suppliers} materials={choices} projects={data.projects} presetProject={filters.project} showProject />
          ) : null}
          {record === "loss" ? (
            <MovementForm title="Damage or waste" description="Choose the material and say whether it was damaged or wasted." action={recordLoss} categories={data.categories} units={data.units} suppliers={data.suppliers} materials={choices} projects={data.projects} showProject showKind />
          ) : null}
          {record === "adjust" && access.admin ? (
            <MovementForm title="Adjust stock" description="Choose the material and correct the quantity. Use a minus to reduce it." action={adjustMaterial} categories={data.categories} units={data.units} suppliers={data.suppliers} materials={choices} allowNegative />
          ) : null}
          {record === "adjust" && !access.admin ? <p className="text-sm text-[#6f6b64]">Only an admin can adjust stock.</p> : null}
        </div>
      ) : null}
      {data.error ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">{data.error}</p> : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total Materials" value={String(data.catalog.length)} icon={<LayersIcon />} />
        <StatCard label="Inventory Value" value={access.money ? (priced ? money(stockValue) : "—") : "Hidden"} icon={<CoinIcon />} />
        <StatCard label="Low Stock Items" value={String(data.lowCount)} tone="bad" icon={<AlertIcon />} />
        <StatCard label="Active Suppliers" value={access.suppliers ? String(data.suppliers.length) : "—"} tone="good" icon={<PeopleIcon />} />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <StagePanel title="Stock Status" icon={<BoxIcon />}>
          <StockDonut slices={[
            { name: "In Stock", value: inCount },
            { name: "Low Stock", value: lowOnly },
            { name: "Out of Stock", value: outCount },
            { name: "Inactive", value: inactiveCount },
          ]} />
        </StagePanel>
        <StagePanel title="Recent Purchases" icon={<CubeIcon />}>
          {recent.length === 0 ? <p className="text-sm text-[#6f6b64]">No receipts yet.</p> : (
            <ul className="space-y-4 text-sm">
              {recent.slice(0, 3).map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#f6ead6] text-[#8a6232]"><CubeIcon /></span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{row.material_name}</span>
                      <span className="text-xs text-[#8a857c]">{displayDate(row.txn_date)}</span>
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block">{qty(row.quantity)} {unitLabel(row.unit)}</span>
                    <span className="text-xs text-[#6f6b64]">{access.money ? money(row.amount ?? (row.unit_cost ?? 0) * row.quantity) : ""}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </StagePanel>
        <StagePanel title="Price Alerts" icon={<ChartIcon />}>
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
        <StagePanel title="Quick Actions" icon={<BoltIcon />}>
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
    </section>
  );
}

function LayersIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 4 4 8l8 4 8-4-8-4Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><path d="M4 12l8 4 8-4M4 16l8 4 8-4" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>;
}
function CoinIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><ellipse cx="12" cy="7" rx="7" ry="3" stroke="currentColor" strokeWidth="1.6" /><path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5" stroke="currentColor" strokeWidth="1.6" /></svg>;
}
function AlertIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 4 3 19h18L12 4Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><path d="M12 10v4M12 16.5v.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>;
}
function PeopleIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="9" cy="9" r="3" stroke="currentColor" strokeWidth="1.6" /><circle cx="16" cy="10" r="2.2" stroke="currentColor" strokeWidth="1.6" /><path d="M4 18c.6-2.4 2.5-3.5 5-3.5s4.4 1.1 5 3.5M14 14.6c1.4-.4 2.6-.2 4 .8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>;
}
function BoxIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 8l8-4 8 4-8 4-8-4Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><path d="M4 8v8l8 4 8-4V8" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>;
}
function CubeIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3 4 7.5 12 12l8-4.5L12 3Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><path d="M4 7.5V16.5L12 21l8-4.5V7.5" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>;
}
function ChartIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 19V9M12 19V5M19 19v-7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>;
}
function BoltIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M13 3 5 14h7l-1 7 8-11h-7l1-7Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>;
}

function Blocked({ title, body }: { title: string; body: string }) {
  return (
    <section>
      <h1 className="text-[32px] font-semibold tracking-[-0.03em]">{title}</h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-[#6f6b64]">{body}</p>
    </section>
  );
}
