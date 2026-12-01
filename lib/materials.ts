import { createClient } from "@/lib/supabase/server";
import { loadStudioSession, type StudioSession } from "@/lib/studio";

export const materialCategories = [
  "Blocks",
  "Cement",
  "Tiles",
  "Stair tiles",
  "Spot lights",
  "Chandlier",
  "LED strips",
  "Mirrors",
  "Bathroom fixtures",
] as const;

export const materialUnits = [
  { value: "bag", label: "Bags" },
  { value: "kg", label: "Kilograms" },
  { value: "tonne", label: "Tonnes" },
  { value: "litre", label: "Litres" },
  { value: "metre", label: "Metres" },
  { value: "square_metre", label: "Square metres (m²)" },
  { value: "square_foot", label: "Square feet" },
  { value: "cubic_foot", label: "Cubic feet" },
  { value: "piece", label: "Pieces" },
] as const;

export const movementKinds = [
  { value: "receipt", label: "Received" },
  { value: "issue", label: "Issued to project" },
  { value: "damage", label: "Damaged" },
  { value: "waste", label: "Wasted" },
  { value: "adjustment", label: "Adjustment" },
  { value: "return", label: "Returned to stock" },
] as const;

export function unitLabel(unit: string) {
  return materialUnits.find((item) => item.value === unit)?.label ?? unit;
}

export function kindLabel(kind: string) {
  return movementKinds.find((item) => item.value === kind)?.label ?? kind;
}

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

export async function loadMaterialCentre(filters?: { q?: string; category?: string; stock?: string; includeLedger?: boolean }) {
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
  };
  if (!session.configured || !session.signedIn || !access.view) return empty;

  const supabase = await createClient();
  if (!supabase) return { ...empty, error: "Supabase is not connected." };

  // One round trip instead of three: memberships, the lists and the settings do not depend on
  // each other. Suppliers are fetched up front and dropped below if this person may not see them.
  const [membershipsResult, stock, ledger, projects, suppliersResult, settings] = await Promise.all([
    supabase.from("project_members").select("can_view_costs"),
    supabase.from("material_stock").select("id, code, name, category, unit, minimum_qty, storage_location, notes, specification, active, unit_cost, supplier_id, supplier_name, available_qty").order("name"),
    filters?.includeLedger
      ? supabase.from("material_ledger").select("id, material_item_id, project_id, kind, quantity, txn_date, reference, notes, material_name, material_code, unit, project_name, unit_cost, amount, supplier_name, actor_name").order("txn_date", { ascending: false }).limit(300)
      : Promise.resolve({ data: [], error: null }),
    supabase.from("projects").select("id, name").order("name"),
    supabase.from("suppliers").select("id, name").eq("active", true).order("name"),
    supabase.from("company_settings").select("material_categories").eq("id", 1).maybeSingle(),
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
    ...materialCategories,
    ...configured,
    ...items.map((item) => item.category).filter((value): value is string => Boolean(value)),
  ])].sort((a, b) => a.localeCompare(b));
  const lowCount = items.filter((item) => item.active && item.available_qty <= item.minimum_qty).length;
  const catalog = items.slice();
  const q = filters?.q?.trim().toLowerCase() ?? "";
  if (q) {
    items = items.filter((item) =>
      [item.name, item.code, item.category, item.supplier_name, item.storage_location].some((value) =>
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
  };
}

export function isLowStock(item: Pick<MaterialRow, "active" | "available_qty" | "minimum_qty">) {
  return item.active && item.available_qty <= item.minimum_qty;
}
