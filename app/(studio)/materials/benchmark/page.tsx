import { PriceTrend } from "@/components/materials-charts";
import { StageHead, StagePanel, StatCard } from "@/components/materials-kit";
import { DataTable } from "@/components/studio-table";
import { money } from "@/lib/format";
import { loadMaterialCentre, unitLabel } from "@/lib/materials";
import { increasePercent } from "@/lib/price-template-data";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Observation = { price: number; supplier: string; date: string; unit: string; specification: string };

export default async function BenchmarkPage() {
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
      increase,
      lowest,
      highest,
      average,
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

  return (
    <section className="space-y-4">
      <StageHead
        step="07  Price benchmark"
        title="Price benchmark"
        note={baseline.data ? `Increase is the gap from the lowest observed rate to the highest, for the same material and unit. The active baseline is ${baseline.data.version}.` : "Increase is the gap from the lowest observed rate to the highest. One rate is not a comparison."}
      />
      {rows[0] ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <StagePanel title={rows.slice().sort((a, b) => (b.increase ?? -1) - (a.increase ?? -1))[0]?.name ?? "Comparison"}>
            <PriceTrend points={rows.slice().sort((a, b) => (b.increase ?? -1) - (a.increase ?? -1))[0]?.points ?? []} />
          </StagePanel>
          <div className="grid grid-cols-2 gap-3">
            {(() => {
              const focus = rows.slice().sort((a, b) => (b.increase ?? -1) - (a.increase ?? -1))[0];
              return (
                <>
                  <StatCard label="Lowest price" value={focus?.lowest != null ? money(focus.lowest) : "—"} />
                  <StatCard label="Highest price" value={focus?.highest != null ? money(focus.highest) : "—"} />
                  <StatCard label="Average" value={focus?.average != null ? money(focus.average) : "—"} />
                  <StatCard label="Increase" value={focus?.increase != null ? `${focus.increase.toFixed(2)}%` : "Insufficient"} hint="(highest − lowest) ÷ lowest" />
                </>
              );
            })()}
          </div>
        </div>
      ) : null}
      <DataTable
        columns={["Item", "Unit", "Baseline", "Lowest price", "Highest price", "Average", "Latest", "Supplier", "Increase", "Against baseline"]}
        empty="No comparable prices have been recorded."
        rows={rows}
      />
    </section>
  );
}
