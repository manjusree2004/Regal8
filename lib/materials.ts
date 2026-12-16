import { createClient } from "@/lib/supabase/server";
import { unitChoices } from "@/lib/material-units";
import { loadStudioSession, type StudioSession } from "@/lib/studio";

export { movementKinds, unitLabel, kindLabel } from "@/lib/material-options";

export type MaterialAccess = {
  session: StudioSession;
  view: boolean;
  record: boolean;
  admin: boolean;
  money: boolean;
  suppliers: boolean;
};

export function materialAccess(session: StudioSession, canSeeFinance: boolean): MaterialAccess {
  const role = session.role;
  const view = session.signedIn && (role === "admin" || role === "supervisor" || role === "employee");
  const record = session.signedIn && (role === "admin" || role === "supervisor");
  return {
    session,
    view,
    record,
    admin: role === "admin",
    money: canSeeFinance,
    suppliers: record || canSeeFinance,
  };
}

export type MaterialRow = {
  id: string;
  code: string | null;
  name: string;
  category: string | null;
  unit: string;
  minimum_qty: number;
  storage_location: string | null;
  notes: string | null;
  specification: string | null;
  active: boolean;
  unit_cost: number | null;
  supplier_id: string | null;
  supplier_name: string | null;
  available_qty: number;
};

export type LedgerRow = {
  id: string;
  material_item_id: string;
  project_id: string | null;
  kind: string;
  quantity: number;
  txn_date: string;
  reference: string | null;
  notes: string | null;
  material_name: string;
  material_code: string | null;
  unit: string;
  project_name: string | null;
  unit_cost: number | null;
  amount: number | null;
  supplier_name: string | null;
  actor_name: string | null;
};

function num(value: unknown) {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function loadMaterialGate() {
  const session = await loadStudioSession();
  return materialAccess(session, false);
}

export async function loadMaterialCentre(filters?: {
  q?: string;
  category?: string;
  stock?: string;
  includeLedger?: boolean;
  includeStock?: boolean;
  includeProjects?: boolean;
  includeSuppliers?: boolean;
  includeSettings?: boolean;
}) {
  const session = await loadStudioSession();
  const access = materialAccess(session, false);
  const empty = {
    access,
    error: null as string | null,
    items: [] as MaterialRow[],
    catalog: [] as MaterialRow[],
    categories: [] as string[],
    categoryOptions: [] as string[],
    lowCount: 0,
    ledger: [] as LedgerRow[],
    projects: [] as { id: string; name: string }[],
    suppliers: [] as { id: string; name: string }[],
    units: [] as { value: string; label: string }[],
  };
  if (!session.configured || !session.signedIn || !access.view) return empty;

  const supabase = await createClient();
  if (!supabase) return { ...empty, error: "Supabase is not connected." };

  // One round trip instead of three: memberships, the lists and the settings do not depend on
  // each other. Suppliers are fetched up front and dropped below if this person may not see them.
  const wantStock = filters?.includeStock !== false;
  const wantLedger = Boolean(filters?.includeLedger);
  const wantProjects = filters?.includeProjects !== false;
  const wantSuppliers = filters?.includeSuppliers !== false;
  const wantSettings = filters?.includeSettings !== false;
  const none = { data: [] as never[], error: null };
  const [membershipsResult, stock, ledger, projects, suppliersResult, settings, unitSettings] = await Promise.all([
    // Own row only: RLS also returns teammates' rows, and their cost access is not this person's.
    supabase.from("project_members").select("can_view_costs").eq("user_id", session.userId ?? ""),
    wantStock
      ? supabase.from("material_stock").select("id, code, name, category, unit, minimum_qty, storage_location, notes, specification, active, unit_cost, supplier_id, supplier_name, available_qty").order("name")
      : Promise.resolve(none),
    wantLedger
      ? supabase.from("material_ledger").select("id, material_item_id, project_id, kind, quantity, txn_date, reference, notes, material_name, material_code, unit, project_name, unit_cost, amount, supplier_name, actor_name").order("txn_date", { ascending: false }).limit(300)
      : Promise.resolve(none),
    wantProjects ? supabase.from("projects").select("id, name").order("name") : Promise.resolve(none),
    wantSuppliers ? supabase.from("suppliers").select("id, name").eq("active", true).order("name") : Promise.resolve(none),
    wantSettings ? supabase.from("company_settings").select("material_categories").eq("id", 1).maybeSingle() : Promise.resolve({ data: null, error: null }),
    wantSettings ? supabase.from("company_settings").select("material_units").eq("id", 1).maybeSingle() : Promise.resolve({ data: null, error: null }),
  ]);
  const money = session.role === "admin" || (membershipsResult.data ?? []).some((row) => row.can_view_costs);
  const allowed = materialAccess(session, money);
  const suppliers = allowed.suppliers ? suppliersResult : { data: [] as { id: string; name: string }[], error: null };

  const error = stock.error?.message ?? ledger.error?.message ?? projects.error?.message ?? suppliers.error?.message ?? null;
  let items = ((stock.data ?? []) as MaterialRow[]).map((row) => ({
    ...row,
    minimum_qty: Number(row.minimum_qty ?? 0),
    available_qty: Number(row.available_qty ?? 0),
    unit_cost: num(row.unit_cost),
  }));
  const configured = Array.isArray(settings.data?.material_categories)
    ? settings.data.material_categories.map((category: string) => category.trim()).filter(Boolean)
    : [];
  const categories = [...new Set([
    ...configured,
    ...items.map((item) => item.category).filter((value): value is string => Boolean(value)),
  ])].sort((a, b) => a.localeCompare(b));
  const configuredUnits = !unitSettings.error && Array.isArray(unitSettings.data?.material_units)
    ? unitSettings.data.material_units
    : [];
  const units = unitChoices([
    ...configuredUnits,
    ...items.map((item) => item.unit),
  ]);
  const lowCount = items.filter((item) => item.active && item.available_qty <= item.minimum_qty).length;
  const catalog = items.slice();
  const q = filters?.q?.trim().toLowerCase() ?? "";
  if (q) {
    items = items.filter((item) =>
      [item.name, item.code, item.category, item.specification, item.supplier_name, item.storage_location].some((value) =>
        value?.toLowerCase().includes(q),
      ),
    );
  }
  if (filters?.category) items = items.filter((item) => item.category === filters.category);
  if (filters?.stock === "low") {
    items = items.filter((item) => item.active && item.available_qty <= item.minimum_qty);
  }

  return {
    access: allowed,
    error,
    items,
    catalog,
    categories,
    categoryOptions: categories,
    lowCount,
    ledger: ((ledger.data ?? []) as LedgerRow[]).map((row) => ({
      ...row,
      quantity: Number(row.quantity),
      unit_cost: num(row.unit_cost),
      amount: num(row.amount),
    })),
    projects: projects.data ?? [],
    suppliers: suppliers.data ?? [],
    units,
  };
}

export function isLowStock(item: Pick<MaterialRow, "active" | "available_qty" | "minimum_qty">) {
  return item.active && item.available_qty <= item.minimum_qty;
}
