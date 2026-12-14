"use server";

import { redirect } from "next/navigation";
import { mapUnit, parseWorkbook, type PriceRow } from "@/lib/price-workbook";
import { materialUnits } from "@/lib/material-options";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

const units = new Set<string>(materialUnits.map((unit) => unit.value));

async function gate(mode: "admin" | "record") {
  const session = await loadStudioSession();
  if (!session.configured) return { supabase: null, session, error: "Supabase is not connected. Nothing was saved." };
  if (!session.signedIn) return { supabase: null, session, error: "Sign in is required. Nothing was saved." };
  if (mode === "admin" && session.role !== "admin") return { supabase: null, session, error: "Only an admin can do that." };
  if (mode === "record" && session.role !== "admin" && session.role !== "supervisor") {
    return { supabase: null, session, error: "Your account cannot change material stock." };
  }
  return { supabase: await createClient(), session, error: null };
}

function missing(message: string) {
  return /does not exist|schema cache|could not find/i.test(message);
}

type Line = { materialId: string; name: string; specification: string; quantity: number; unit: string; price: number };

function linesFrom(formData: FormData): { lines: Line[]; error: string | null } {
  const ids = formData.getAll("lineMaterial").map(String);
  const names = formData.getAll("lineName").map(String);
  const specs = formData.getAll("lineSpec").map(String);
  const qtys = formData.getAll("lineQty").map(String);
  const unitsIn = formData.getAll("lineUnit").map(String);
  const prices = formData.getAll("linePrice").map(String);
  const count = Math.max(ids.length, names.length, qtys.length);
  const lines: Line[] = [];
  for (let index = 0; index < count; index += 1) {
    const name = (names[index] ?? "").trim();
    const materialId = (ids[index] ?? "").trim();
    const quantity = Number(qtys[index] ?? "");
    const price = Number(prices[index] ?? "");
    const unit = mapUnit(unitsIn[index] ?? "") || (units.has(unitsIn[index] ?? "") ? unitsIn[index] : "");
    const blank = !materialId && !name && !(qtys[index] ?? "").trim() && !(prices[index] ?? "").trim();
    if (blank) continue;
    if (!materialId && !name) return { lines: [], error: "Each line needs a material." };
    if (!Number.isFinite(quantity) || quantity <= 0) return { lines: [], error: "Each line needs a quantity above zero." };
    if (!Number.isFinite(price) || price < 0) return { lines: [], error: "Each line needs a unit price of zero or more." };
    if (!unit) return { lines: [], error: "Each line needs a unit the store already uses." };
    lines.push({ materialId, name, specification: (specs[index] ?? "").trim(), quantity, unit, price });
  }
  if (!lines.length) return { lines: [], error: "Add at least one material line." };
  return { lines, error: null };
}

async function supplierFrom(supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>, formData: FormData) {
  const choice = String(formData.get("supplierId") ?? "");
  if (choice && choice !== "other") return choice;
  const name = String(formData.get("supplierName") ?? "").trim();
  if (!name) return null;
  const { data: existing } = await supabase.from("suppliers").select("id").ilike("name", name).limit(1).maybeSingle();
  if (existing?.id) return existing.id as string;
  const { data, error } = await supabase.from("suppliers").insert({ name }).select("id").single();
  if (error || !data) return null;
  return data.id as string;
}

async function materialFor(
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>,
  line: Line,
  supplierId: string | null,
) {
  if (line.materialId) return { id: line.materialId, error: null as string | null };
  let query = supabase.from("material_items").select("id, specification, unit").ilike("name", line.name);
  const { data: found, error } = await query;
  if (error) return { id: "", error: error.message };
  const match = (found ?? []).find((item) => {
    const spec = String(item.specification ?? "").trim().toLowerCase();
    return spec === line.specification.toLowerCase() && item.unit === line.unit;
  });
  if (match?.id) return { id: match.id as string, error: null };
  const { data, error: insertError } = await supabase.from("material_items").insert({
    name: line.name,
    specification: line.specification || null,
    unit: line.unit,
    unit_cost: line.price,
    supplier_id: supplierId,
    category: "Purchases",
  }).select("id").single();
  if (insertError || !data) return { id: "", error: insertError?.message ?? "The material could not be saved." };
  return { id: data.id as string, error: null };
}

async function postOpenLines(
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>,
  purchaseId: string,
) {
  const purchase = await supabase.from("purchases").select("id, supplier_id, invoice_no, purchase_date, project_id, status").eq("id", purchaseId).single();
  if (purchase.error || !purchase.data) return purchase.error?.message ?? "That purchase was not found.";
  if (purchase.data.status === "verified") return null;
  const items = await supabase.from("purchase_items").select("id, material_item_id, quantity, unit_price, specification, transaction_id").eq("purchase_id", purchaseId);
  if (items.error) return items.error.message;
  for (const item of items.data ?? []) {
    if (item.transaction_id) continue;
    const posted = await supabase.from("material_transactions").insert({
      material_item_id: item.material_item_id,
      project_id: purchase.data.project_id,
      supplier_id: purchase.data.supplier_id,
      kind: "receipt",
      quantity: item.quantity,
      unit_cost: item.unit_price,
      txn_date: purchase.data.purchase_date,
      reference: purchase.data.invoice_no,
      notes: item.specification ? `Specification: ${item.specification}` : null,
    }).select("id").single();
    if (posted.error || !posted.data) return posted.error?.message ?? "Stock could not be received.";
    const linked = await supabase.from("purchase_items").update({ transaction_id: posted.data.id }).eq("id", item.id).is("transaction_id", null).select("id");
    if (linked.error) return linked.error.message;
    if (!linked.data?.length) {
      await supabase.from("material_transactions").delete().eq("id", posted.data.id);
      return "This purchase line was already posted. Stock was not added again.";
    }
    await supabase.from("price_history").insert({
      material_item_id: item.material_item_id,
      supplier_id: purchase.data.supplier_id,
      specification: item.specification,
      unit_price: item.unit_price,
      observed_on: purchase.data.purchase_date,
      source: purchase.data.invoice_no ? `Invoice ${purchase.data.invoice_no}` : "Purchase",
      purchase_item_id: item.id,
    });
  }
  const done = await supabase.from("purchases").update({ status: "verified" }).eq("id", purchaseId).eq("status", "draft").select("id");
  if (done.error) return done.error.message;
  return null;
}

export async function savePurchase(formData: FormData) {
  const { supabase, session, error } = await gate("record");
  if (error || !supabase) return { error };
  const supplierId = await supplierFrom(supabase, formData);
  if (!supplierId) return { error: "Choose a supplier." };
  const invoice = String(formData.get("invoice") ?? "").trim();
  const purchaseDate = String(formData.get("date") ?? "");
  const invoiceDate = String(formData.get("invoiceDate") ?? "").trim();
  const projectId = String(formData.get("projectId") ?? "").trim();
  const tax = Number(String(formData.get("tax") ?? "").trim() || "0");
  if (!purchaseDate) return { error: "Choose the purchase date." };
  if (!Number.isFinite(tax) || tax < 0) return { error: "Tax cannot be negative." };
  const parsed = linesFrom(formData);
  if (parsed.error) return { error: parsed.error };

  if (invoice) {
    const existing = await supabase.from("purchases").select("id, status").eq("supplier_id", supplierId).ilike("invoice_no", invoice).maybeSingle();
    if (existing.error) {
      if (missing(existing.error.message)) return { error: "Purchases are not on the database yet. Receive stock still works from Materials." };
      return { error: existing.error.message };
    }
    if (existing.data?.status === "verified") return { error: "This invoice is already recorded. Stock was not added again." };
    if (existing.data?.id) {
      const finish = await postOpenLines(supabase, existing.data.id);
      if (finish) return { error: finish };
      redirect("/materials/purchases?notice=saved");
    }
  }

  const created = await supabase.from("purchases").insert({
    supplier_id: supplierId,
    invoice_no: invoice || null,
    invoice_date: invoiceDate || null,
    purchase_date: purchaseDate,
    project_id: projectId || null,
    currency: "AED",
    notes: String(formData.get("notes") ?? "").trim() || null,
    tax,
    status: "draft",
    created_by: session.userId,
  }).select("id").single();
  if (created.error || !created.data) {
    if (created.error && missing(created.error.message)) return { error: "Purchases are not on the database yet. Receive stock still works from Materials." };
    return { error: created.error?.message ?? "The purchase could not be saved." };
  }

  for (const line of parsed.lines) {
    const material = await materialFor(supabase, line, supplierId);
    if (material.error || !material.id) return { error: material.error ?? "The material could not be saved." };
    const item = await supabase.from("purchase_items").insert({
      purchase_id: created.data.id,
      material_item_id: material.id,
      specification: line.specification || null,
      quantity: line.quantity,
      unit: line.unit,
      unit_price: line.price,
    }).select("id").single();
    if (item.error) return { error: item.error.message };
  }
  const finish = await postOpenLines(supabase, created.data.id);
  if (finish) return { error: finish };
  redirect("/materials/purchases?notice=saved");
}

export async function saveAllocation(formData: FormData) {
  const { supabase, session, error } = await gate("record");
  if (error || !supabase) redirect("/materials/allocation?error=" + encodeURIComponent(error ?? "Sign in is required."));
  const projectId = String(formData.get("projectId") ?? "");
  const materialId = String(formData.get("materialId") ?? "");
  const quantity = Number(formData.get("quantity"));
  if (!projectId) redirect("/materials/allocation?error=" + encodeURIComponent("Choose a project."));
  if (!materialId) redirect("/materials/allocation?error=" + encodeURIComponent("Choose a material."));
  if (!Number.isFinite(quantity) || quantity < 0) redirect("/materials/allocation?error=" + encodeURIComponent("Enter the allocated quantity."));
  const { error: insertError } = await supabase.from("material_allocations").insert({
    project_id: projectId,
    material_item_id: materialId,
    allocated_qty: quantity,
    notes: String(formData.get("notes") ?? "").trim() || null,
    created_by: session.userId,
  });
  if (insertError) {
    const message = missing(insertError.message)
      ? "Project allocation is not on the database yet. Issuing stock to a project still works."
      : insertError.message;
    redirect("/materials/allocation?error=" + encodeURIComponent(message));
  }
  redirect("/materials/allocation?notice=saved");
}

async function nextVersion(supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>) {
  const { count } = await supabase.from("price_baselines").select("id", { count: "exact", head: true });
  const number = (count ?? 0) + 1;
  const major = Math.floor((number - 1) / 10) + 1;
  const minor = (number - 1) % 10;
  return `v${major}.${minor}`;
}

export async function uploadPriceList(formData: FormData) {
  const { supabase, session, error } = await gate("admin");
  if (error || !supabase) redirect("/materials/prices?error=" + encodeURIComponent(error ?? "Sign in is required."));
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) redirect("/materials/prices?error=" + encodeURIComponent("Choose an Excel file."));
  if (!file.name.toLowerCase().endsWith(".xlsx")) redirect("/materials/prices?error=" + encodeURIComponent("Use an .xlsx file."));
  const bytes = Buffer.from(await file.arrayBuffer());
  let rows: PriceRow[] = [];
  try {
    rows = await parseWorkbook(bytes);
  } catch {
    redirect("/materials/prices?error=" + encodeURIComponent("That file could not be read. Use the REGAL 8 workbook."));
  }
  if (!rows.length) redirect("/materials/prices?error=" + encodeURIComponent("No material rows were found. The first row of a sheet needs a Material Name or Item column."));
  const version = await nextVersion(supabase);
  const suppliers = new Set(rows.map((row) => row.supplier.trim()).filter(Boolean));
  const created = await supabase.from("price_baselines").insert({
    version,
    filename: file.name,
    status: "review",
    uploaded_by: session.userId,
    material_count: new Set(rows.map((row) => `${row.name}|${row.specification}`.toLowerCase())).size,
    supplier_count: suppliers.size,
    notes: "Prices only. This upload does not add stock.",
  }).select("id").single();
  if (created.error || !created.data) {
    const message = created.error && missing(created.error.message)
      ? "The price list is not on the database yet."
      : created.error?.message ?? "The price list could not be saved.";
    redirect("/materials/prices?error=" + encodeURIComponent(message));
  }
  const path = `${created.data.id}/${file.name.replace(/[^\w.\- ]+/g, "_")}`;
  const stored = await supabase.storage.from("price-lists").upload(path, bytes, {
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    upsert: false,
  });
  if (!stored.error) {
    await supabase.from("price_baselines").update({ storage_path: path }).eq("id", created.data.id);
  }
  const payload = rows.map((row) => ({
    baseline_id: created.data.id,
    material_code: row.code || null,
    name: row.name || (row.verification === "Supplier register" ? row.supplier : "Missing name"),
    category: row.category || null,
    brand: row.brand || null,
    specification: row.specification || null,
    unit: row.unit || null,
    supplier_name: row.supplier || null,
    base_price: row.basePrice,
    minimum_price: row.minimumPrice,
    maximum_price: row.maximumPrice,
    currency: row.currency || "AED",
    quantity: row.quantity,
    source_reference: row.source || null,
    verification_status: row.verification || null,
    row_status: row.error ? "error" : "pending",
    row_error: row.error || null,
  }));
  const inserted = await supabase.from("price_baseline_items").insert(payload);
  if (inserted.error) redirect("/materials/prices?error=" + encodeURIComponent(inserted.error.message));
  redirect(`/materials/prices?baseline=${created.data.id}`);
}

async function ensureSupplier(supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>, name: string) {
  const trimmed = name.trim();
  if (!trimmed) return null;
  const { data: existing } = await supabase.from("suppliers").select("id").ilike("name", trimmed).limit(1).maybeSingle();
  if (existing?.id) return existing.id as string;
  const { data } = await supabase.from("suppliers").insert({ name: trimmed }).select("id").single();
  return (data?.id as string) ?? null;
}

async function ensureMaterial(
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>,
  row: {
    material_code: string | null;
    name: string;
    category: string | null;
    brand: string | null;
    specification: string | null;
    unit: string | null;
    base_price: number | null;
    supplier_id: string | null;
  },
) {
  if (row.material_code) {
    const byCode = await supabase.from("material_items").select("id").eq("code", row.material_code).maybeSingle();
    if (byCode.data?.id) return byCode.data.id as string;
  }
  const found = await supabase.from("material_items").select("id, specification, unit, unit_cost, brand").ilike("name", row.name);
  const match = (found.data ?? []).find((item) => {
    const spec = String(item.specification ?? "").trim().toLowerCase();
    const wanted = String(row.specification ?? "").trim().toLowerCase();
    const unitOk = !row.unit || item.unit === row.unit;
    return spec === wanted && unitOk;
  });
  if (match?.id) {
    const patch: Record<string, string | number | null> = {};
    if (!match.brand && row.brand) patch.brand = row.brand;
    if ((match.unit_cost === null || Number(match.unit_cost) === 0) && row.base_price !== null) patch.unit_cost = row.base_price;
    if (Object.keys(patch).length) await supabase.from("material_items").update(patch).eq("id", match.id);
    return match.id as string;
  }
  if (!row.unit) return null;
  const created = await supabase.from("material_items").insert({
    name: row.name,
    category: row.category,
    brand: row.brand,
    specification: row.specification,
    unit: row.unit,
    unit_cost: row.base_price ?? 0,
    supplier_id: row.supplier_id,
  }).select("id").single();
  if (created.error?.message?.includes("brand")) {
    const again = await supabase.from("material_items").insert({
      name: row.name,
      category: row.category,
      specification: row.specification,
      unit: row.unit,
      unit_cost: row.base_price ?? 0,
      supplier_id: row.supplier_id,
    }).select("id").single();
    return (again.data?.id as string) ?? null;
  }
  return (created.data?.id as string) ?? null;
}

export async function approveBaseline(formData: FormData) {
  const { supabase, error } = await gate("admin");
  if (error || !supabase) redirect("/materials/prices?error=" + encodeURIComponent(error ?? "Sign in is required."));
  const id = String(formData.get("id") ?? "");
  const items = await supabase.from("price_baseline_items").select("*").eq("baseline_id", id).eq("row_status", "pending");
  if (items.error) redirect("/materials/prices?error=" + encodeURIComponent(items.error.message));
  for (const item of items.data ?? []) {
    if (item.verification_status === "Supplier register") {
      const supplierId = item.supplier_name ? await ensureSupplier(supabase, item.supplier_name) : null;
      if (supplierId && item.category) {
        await supabase.from("suppliers").update({ categories: item.category }).eq("id", supplierId);
      }
      await supabase.from("price_baseline_items").update({
        row_status: "approved",
        supplier_id: supplierId,
      }).eq("id", item.id);
      continue;
    }
    const supplierId = item.supplier_name ? await ensureSupplier(supabase, item.supplier_name) : null;
    const materialId = await ensureMaterial(supabase, { ...item, supplier_id: supplierId });
    await supabase.from("price_baseline_items").update({
      row_status: "approved",
      material_item_id: materialId,
      supplier_id: supplierId,
    }).eq("id", item.id);
    if (materialId && item.base_price !== null && item.base_price !== undefined) {
      await supabase.from("price_history").insert({
        material_item_id: materialId,
        supplier_id: supplierId,
        specification: item.specification,
        unit: item.unit,
        unit_price: item.base_price,
        currency: item.currency || "AED",
        source: item.source_reference || "Price list",
      });
    }
  }
  await supabase.from("price_baselines").update({ status: "archived" }).eq("status", "active").neq("id", id);
  const activated = await supabase.from("price_baselines").update({ status: "active" }).eq("id", id).select("id").single();
  if (activated.error) redirect("/materials/prices?error=" + encodeURIComponent(activated.error.message));
  redirect("/materials/prices?notice=active");
}

export async function activateBaseline(formData: FormData) {
  const { supabase, error } = await gate("admin");
  if (error || !supabase) redirect("/materials/prices?error=" + encodeURIComponent(error ?? "Sign in is required."));
  const id = String(formData.get("id") ?? "");
  await supabase.from("price_baselines").update({ status: "archived" }).eq("status", "active").neq("id", id);
  const activated = await supabase.from("price_baselines").update({ status: "active" }).eq("id", id).select("id").single();
  if (activated.error) redirect("/materials/prices?error=" + encodeURIComponent(activated.error.message));
  redirect("/materials/prices?notice=active");
}
