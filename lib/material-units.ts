import type { createClient } from "@/lib/supabase/server";
import { unitLabel } from "@/lib/material-options";

type Client = NonNullable<Awaited<ReturnType<typeof createClient>>>;

export type UnitRule = {
  // True once company_settings.material_units exists. Until that column is applied,
  // any non-empty unit is accepted so existing forms keep working.
  enforce: boolean;
  allowed: Set<string>;
};

export function unitChoices(codes: string[]) {
  return [...new Set(codes.map((code) => code.trim()).filter(Boolean))]
    .sort((a, b) => unitLabel(a).localeCompare(unitLabel(b)))
    .map((value) => ({ value, label: unitLabel(value) }));
}

export async function loadUnitRule(supabase: Client): Promise<UnitRule> {
  const [settings, items] = await Promise.all([
    supabase.from("company_settings").select("material_units").eq("id", 1).maybeSingle(),
    supabase.from("material_items").select("unit").limit(1000),
  ]);
  const columnMissing = Boolean(settings.error && /material_units|schema cache|does not exist/i.test(settings.error.message));
  const configured = !settings.error && Array.isArray(settings.data?.material_units)
    ? settings.data.material_units.map((unit: string) => unit.trim()).filter(Boolean)
    : [];
  const allowed = new Set<string>(configured);
  for (const row of items.data ?? []) {
    const unit = String(row.unit ?? "").trim();
    if (unit) allowed.add(unit);
  }
  return { enforce: !columnMissing, allowed };
}

export function acceptsUnit(rule: UnitRule, unit: string) {
  if (!unit) return false;
  if (!rule.enforce) return true;
  return rule.allowed.has(unit);
}
