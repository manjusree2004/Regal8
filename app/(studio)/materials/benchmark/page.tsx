import { PriceTrend } from "@/components/materials-charts";
import { AutoForm } from "@/components/auto-form";
import { FilterSelect, ModuleScreen, StagePanel, StatCard } from "@/components/materials-kit";
import { DataTable } from "@/components/studio-table";
import { displayDate, money, shiftDate } from "@/lib/format";
import { loadMaterialCentre, unitLabel } from "@/lib/materials";
import { increasePercent } from "@/lib/price-template-data";
import { createClient } from "@/lib/supabase/server";
import { studioToday } from "@/lib/today";

export const dynamic = "force-dynamic";

type Observation = { price: number; supplier: string; date: string; unit: string; specification: string };

export default async function BenchmarkPage({
  searchParams,
}: {
  searchParams: Promise<{ material?: string; period?: string }>;
}) {
  const query = await searchParams;
  const months = query.period === "3" ? 90 : query.period === "6" ? 180 : query.period === "12" ? 365 : 0;
  const cutoff = months ? shiftDate(studioToday(), -months) : "";
  const data = await loadMaterialCentre({ includeLedger: true });
  if (!data.access.view) return <p className="text-sm text-[#6f6b64]">This account cannot open the price benchmark.</p>;
  if (!data.access.money) return <p className="text-sm text-[#6f6b64]">Prices are hidden for this account.</p>;

  const supabase = await createClient();
  const baseline = supabase
    ? await supabase.from("price_baselines").select("id, version, filename").eq("status", "active").maybeSingle()
    : { data: null, error: null };
  const baselineItems = baseline.data
    ? await supabase!.from("price_baseline_items").select("name, specification, unit, base_price, minimum_price, maximum_price, supplier_name").eq("baseline_id", baseline.data.id).eq("row_status", "approved")
    : { data: [], error: baseline.error };

  const groups = new Map<string, { name: string; specification: string; unit: string; prices: Observation[] }>();
  function groupKey(name: string, specification: string, unit: string) {
    const spec = specification && !name.toLowerCase().includes(specification.toLowerCase()) ? specification : "";
    return `${name}|${spec}|${unit}`.toLowerCase();
  }
  for (const row of data.ledger) {
    if (row.kind !== "receipt" || row.unit_cost === null || row.unit_cost <= 0) continue;
    const key = groupKey(row.material_name, "", row.unit);
    const group = groups.get(key) ?? { name: row.material_name, specification: "", unit: row.unit, prices: [] };
    group.prices.push({ price: row.unit_cost, supplier: row.supplier_name || "", date: row.txn_date, unit: row.unit, specification: "" });
    groups.set(key, group);
  }
  for (const item of baselineItems.data ?? []) {
    const unit = item.unit || "";
    const key = groupKey(item.name, item.specification ?? "", unit);
    const group = groups.get(key) ?? { name: item.name, specification: item.specification ?? "", unit, prices: [] };
    if (!group.specification && item.specification) group.specification = item.specification;
    groups.set(key, group);
  }

  if (cutoff) {
    for (const group of groups.values()) {
      group.prices = group.prices.filter((item) => !item.date || item.date >= cutoff);
    }
  }

  const rows = [...groups.values()].map((group) => {
    const matches = (baselineItems.data ?? []).filter((item) => groupKey(item.name, item.specification ?? "", item.unit || "") === groupKey(group.name, group.specification, group.unit));
    const observed = group.prices.map((item) => item.price);
    for (const item of matches) {
      if (item.base_price != null && !observed.includes(Number(item.base_price))) observed.push(Number(item.base_price));
    }
    const lows = [...observed, ...matches.map((item) => item.minimum_price)].filter((value): value is number => typeof value === "number");
    const highs = [...observed, ...matches.map((item) => item.maximum_price)].filter((value): value is number => typeof value === "number");
    const bases = matches.map((item) => item.base_price).filter((value): value is number => typeof value === "number");
    const basePrice = bases.length === 1 ? Number(bases[0]) : null;
    const enough = new Set(observed).size >= 2 || matches.some((item) => item.minimum_price != null && item.maximum_price != null);
    const lowest = lows.length ? Math.min(...lows) : null;
    const highest = highs.length ? Math.max(...highs) : null;
    const latest = [...group.prices].sort((a, b) => b.date.localeCompare(a.date))[0];
    const average = observed.length ? observed.reduce((sum, price) => sum + price, 0) / observed.length : null;
    const increase = lowest !== null && highest !== null && highest > lowest ? increasePercent(lowest, highest) : null;
    const variation = basePrice && latest ? ((latest.price - basePrice) / basePrice) * 100 : null;
    const base = matches[0];
    return {
      key: `${group.name}-${group.specification}-${group.unit}`,
      name: group.specification ? `${group.name} · ${group.specification}` : group.name,
      unit: group.unit,
      increase,
      lowest,
      highest,
      average,
      quotes: [...group.prices].sort((a, b) => b.date.localeCompare(a.date)),
      points: [...group.prices].sort((a, b) => a.date.localeCompare(b.date) || a.price - b.price).map((item, index) => ({
        label: item.supplier || item.date || `Rate ${index + 1}`,
        price: item.price,
      })),
      cells: [
        group.specification ? `${group.name} · ${group.specification}` : group.name,
        group.unit ? unitLabel(group.unit) : "—",
        basePrice != null ? money(basePrice) : "—",
        enough && lowest !== null ? money(lowest) : "Insufficient price history",
        enough && highest !== null ? money(highest) : "Insufficient price history",
        average !== null ? money(average) : "—",
        latest ? money(latest.price) : "—",
        latest?.supplier || base?.supplier_name || "—",
        enough && increase !== null ? `${increase.toFixed(2)}%` : "Insufficient price history",
        variation !== null ? `${variation.toFixed(2)}%` : "—",
      ],
    };
  });

  const focus = rows.find((row) => row.key === query.material) ?? rows.slice().sort((a, b) => (b.increase ?? -1) - (a.increase ?? -1))[0];

  return (
    <ModuleScreen
      step={7}
      title="Price Benchmark & Variation"
      crumb={[{ href: "/materials", label: "Materials" }, { label: "Price Benchmark" }]}
      heading="Price Benchmark"
      note="Historical prices, supplier comparison and variations."
    >
      <AutoForm action="/materials/benchmark" className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-[#6f6b64]">
          Material
          <FilterSelect name="material" defaultValue={focus?.key ?? ""}>
            {rows.map((row) => <option key={row.key} value={row.key}>{row.name}</option>)}
          </FilterSelect>
        </label>
        <label className="text-xs text-[#6f6b64]">
          Period
          <FilterSelect name="period" defaultValue={query.period ?? ""}>
            <option value="">All recorded rates</option>
            <option value="12">Last 12 Months</option>
            <option value="6">Last 6 Months</option>
            <option value="3">Last 3 Months</option>
          </FilterSelect>
        </label>
      </AutoForm>
      {focus ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <StagePanel title={`Price Trend (AED / ${focus.unit ? unitLabel(focus.unit) : "unit"})`}>
            <PriceTrend points={focus.points} />
          </StagePanel>
          <div className="grid grid-cols-2 gap-3">
            <StatCard label="Lowest Price" value={focus.lowest != null && focus.increase != null ? money(focus.lowest) : "—"} />
            <StatCard label="Highest Price" value={focus.highest != null && focus.increase != null ? money(focus.highest) : "—"} />
            <StatCard label="Average Price" value={focus.average != null ? money(focus.average) : "—"} />
            <StatCard label="Variation" value={focus.increase != null ? `${focus.increase.toFixed(2)}%` : "Insufficient"} tone="good" />
          </div>
        </div>
      ) : <p className="text-sm text-[#6f6b64]">No prices have been recorded.</p>}
      <StagePanel title="Supplier-wise Price Comparison">
        <DataTable
          columns={["Supplier", "Price (AED)", "vs. Avg", "Last Purchase"]}
          empty="No supplier prices for this material."
          rows={(focus?.quotes ?? []).map((quote, index) => {
            const versus = focus?.average ? ((quote.price - focus.average) / focus.average) * 100 : null;
            return {
              key: `${quote.supplier}-${quote.date}-${index}`,
              cells: [
                quote.supplier || "—",
                money(quote.price),
                versus === null ? "—" : <span key="vs" className={versus > 0 ? "text-[#c4554a]" : "text-[#217a45]"}>{versus > 0 ? "+" : ""}{versus.toFixed(1)}%</span>,
                displayDate(quote.date) || "—",
              ],
            };
          })}
        />
      </StagePanel>
      <DataTable
        columns={["Item", "Unit", "Baseline", "Lowest price", "Highest price", "Average", "Latest", "Supplier", "Increase", "Against baseline"]}
        empty="No comparable prices have been recorded."
        rows={rows}
      />
    </ModuleScreen>
  );
}
