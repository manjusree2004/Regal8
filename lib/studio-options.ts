import { createClient } from "@/lib/supabase/server";
import { snagCategories } from "@/lib/snag-labels";
import { stageSuggestions } from "@/lib/site-photos";

export const studioListKeys = [
  "worker_trade",
  "payment_category",
  "snag_category",
  "site_stage",
  "building_preset",
  "document_category",
] as const;

export type StudioListKey = (typeof studioListKeys)[number];

export type StudioOption = {
  id: string;
  name: string;
  active: boolean;
  protected: boolean;
};

const documentCategories = [
  "drawings",
  "plans",
  "interior",
  "contracts",
  "quotations",
  "invoices",
  "bills",
  "receipts",
  "photographs",
  "reports",
  "people",
];

export const studioListMeta: Record<StudioListKey, { title: string; note: string; fallback: readonly string[] }> = {
  worker_trade: {
    title: "Site-worker trades",
    note: "Used when a worker is added or edited. A trade already saved on a worker stays on that record if you rename or switch this one off.",
    fallback: ["Carpenter", "Mason", "Helper", "Painter", "Electrician", "Plumber", "Steel fixer", "Welder", "Tile mason", "Labour", "Supervisor"],
  },
  payment_category: {
    title: "Payment-request categories",
    note: "Used on payment requests. This is separate from the expense categories the finance books calculate with.",
    fallback: ["Materials", "Labour", "Equipment", "Transportation", "Fuel", "Food", "Tools", "Miscellaneous"],
  },
  snag_category: {
    title: "Snag categories",
    note: "Used when a snag is opened and when the snag list is filtered.",
    fallback: snagCategories,
  },
  site_stage: {
    title: "Site-photo stages",
    note: "Suggestions on the site diary and photo forms. A photo already saved keeps the stage written on it.",
    fallback: stageSuggestions,
  },
  building_preset: {
    title: "Building configurations",
    note: "Presets such as G and G+1 on project create and edit. A project can still keep a custom value.",
    fallback: ["G", "G+1", "G+2", "G+3", "G+4"],
  },
  document_category: {
    title: "Document folders",
    note: "Folders for project files. Photographs stays on, because site photos use that folder.",
    fallback: documentCategories,
  },
};

export function isStudioListKey(value: string): value is StudioListKey {
  return (studioListKeys as readonly string[]).includes(value);
}

export function optionLabel(name: string) {
  if (name !== name.toLowerCase() || /\s/.test(name)) return name;
  return name.replaceAll("_", " ").replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

export function withCurrent(names: string[], current: string | null | undefined) {
  const value = (current ?? "").trim();
  if (!value || names.some((name) => name.toLowerCase() === value.toLowerCase())) return names;
  return [value, ...names];
}

function missingTable(message: string) {
  return /studio_options|schema cache|does not exist|could not find/i.test(message);
}

export async function loadStudioList(key: StudioListKey) {
  const fallback = studioListMeta[key].fallback.map((name, index) => ({
    id: `fallback-${key}-${index}`,
    name,
    active: true,
    protected: key === "document_category" && name === "photographs",
  }));
  const names = fallback.map((row) => row.name);
  const supabase = await createClient();
  if (!supabase) return { ready: false, rows: fallback, names, error: null as string | null };
  const { data, error } = await supabase.from("studio_options").select("id, name, active, protected").eq("list_key", key).order("name");
  if (error) {
    if (missingTable(error.message)) return { ready: false, rows: fallback, names, error: null };
    return { ready: false, rows: fallback, names, error: error.message };
  }
  const rows = (data ?? []).map((row) => ({
    id: String(row.id),
    name: String(row.name),
    active: row.active !== false,
    protected: row.protected === true,
  }));
  return { ready: true, rows, names: rows.filter((row) => row.active).map((row) => row.name), error: null };
}

export async function acceptStudioOption(key: StudioListKey, value: string) {
  const trimmed = value.trim();
  if (!trimmed) return false;
  const list = await loadStudioList(key);
  return list.names.some((name) => name.toLowerCase() === trimmed.toLowerCase());
}
