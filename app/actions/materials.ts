"use server";

import { redirect } from "next/navigation";
import { acceptsUnit, loadUnitRule } from "@/lib/material-units";
import { createClient } from "@/lib/supabase/server";
import { forgetReports } from "@/lib/reports";
import { loadStudioSession } from "@/lib/studio";

async function gate(mode: "admin" | "record") {
  const session = await loadStudioSession();
  if (!session.configured) return { supabase: null, error: "Supabase is not connected. Nothing was saved." };
  if (!session.signedIn) return { supabase: null, error: "Sign in is required. Nothing was saved." };
  if (mode === "admin" && session.role !== "admin") return { supabase: null, error: "Only an admin can do that." };
  if (mode === "record" && session.role !== "admin" && session.role !== "supervisor") {
    return { supabase: null, error: "Your account cannot change material stock." };
  }
  return { supabase: await createClient(), error: null };
}

function money(value: FormData, name: string) {
  const raw = String(value.get(name) ?? "").trim();
  if (!raw) return 0;
  const amount = Number(raw);
  return Number.isFinite(amount) ? amount : Number.NaN;
}

export async function saveMaterial(formData: FormData) {
  const { supabase, error } = await gate("admin");
  if (error || !supabase) return { error };
  const name = String(formData.get("name") ?? "").trim();
  const unit = String(formData.get("unit") ?? "");
  const minimum = money(formData, "minimum");
  const price = money(formData, "price");
  if (!name) return { error: "Enter a material name." };
  const rule = await loadUnitRule(supabase);
  const id = String(formData.get("id") ?? "");
  let unitOk = acceptsUnit(rule, unit);
  if (!unitOk && id) {
    const current = await supabase.from("material_items").select("unit").eq("id", id).maybeSingle();
    unitOk = current.data?.unit === unit;
  }
  if (!unitOk) return { error: "Choose a unit from General settings." };
  if (!Number.isFinite(minimum) || minimum < 0) return { error: "Minimum stock cannot be negative." };
  if (!Number.isFinite(price) || price < 0) return { error: "Unit price cannot be negative." };

  const categoryChoice = String(formData.get("category") ?? "").trim();
  const category = (categoryChoice === "other" ? String(formData.get("newCategory") ?? "").trim() : categoryChoice) || null;
  const payload = {
    name,
    category,
    unit,
    minimum_qty: minimum,
    unit_cost: price,
    storage_location: String(formData.get("location") ?? "").trim() || null,
    supplier_id: await supplierId(supabase, formData),
    notes: String(formData.get("notes") ?? "").trim() || null,
    specification: String(formData.get("specification") ?? "").trim() || null,
    active: formData.get("active") === "on",
  };
  const brand = String(formData.get("brand") ?? "").trim();
  const materialPayload = brand ? { ...payload, brand } : payload;
  if (category) {
    const { data: settings } = await supabase.from("company_settings").select("material_categories").eq("id", 1).maybeSingle();
    const current = Array.isArray(settings?.material_categories) ? settings.material_categories : [];
    if (!current.includes(category)) {
      await supabase.from("company_settings").update({ material_categories: [...current, category].sort() }).eq("id", 1);
    }
  }

  const write = async (body: Record<string, unknown>) => id
    ? supabase.from("material_items").update(body).eq("id", id).select("id").single()
    : supabase.from("material_items").insert(body).select("id").single();
  let saved = await write(materialPayload);
  if (saved.error && /brand/i.test(saved.error.message)) {
    saved = await write(payload);
  }
  if (saved.error || !saved.data) return { error: saved.error?.message ?? "The material could not be saved." };
  if (id) redirect(`/materials/${id}`);
  const data = saved.data;
  redirect(`/materials/${data.id}`);
}

export async function deleteMaterial(formData: FormData) {
  const { supabase, error } = await gate("admin");
  if (error || !supabase) return { error };
  const id = String(formData.get("id") ?? "");
  const { error: deleteError } = await supabase.from("material_items").delete().eq("id", id);
  if (deleteError) return { error: deleteError.message };
  redirect("/materials");
}

export async function saveSupplier(formData: FormData) {
  const { supabase, error } = await gate("admin");
  if (error || !supabase) return { error };
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Enter the supplier name." };
  const id = String(formData.get("id") ?? "");
  const payload = {
    name,
    phone: String(formData.get("phone") ?? "").trim() || null,
    email: String(formData.get("email") ?? "").trim() || null,
    notes: String(formData.get("notes") ?? "").trim() || null,
    contact_person: String(formData.get("contact") ?? "").trim() || null,
    address: String(formData.get("address") ?? "").trim() || null,
    categories: String(formData.get("categories") ?? "").trim() || null,
  };
  const write = async (body: Record<string, unknown>) => id
    ? supabase.from("suppliers").update(body).eq("id", id).select("id").single()
    : supabase.from("suppliers").insert(body).select("id").single();
  let saved = await write(payload);
  if (saved.error && /contact_person|address|categories/i.test(saved.error.message)) {
    const { contact_person: _contact, address: _address, categories: _categories, ...basic } = payload;
    saved = await write(basic);
  }
  if (saved.error) return { error: saved.error.message };
  redirect(id ? `/materials/suppliers/${id}` : "/materials/suppliers");
}

async function supplierId(supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>, formData: FormData) {
  const choice = String(formData.get("supplierId") ?? "");
  if (choice && choice !== "other") return choice;
  const name = String(formData.get("supplierName") ?? "").trim();
  if (!name) return null;
  const { data: existing } = await supabase.from("suppliers").select("id").ilike("name", name).limit(1).maybeSingle();
  if (existing?.id) return existing.id;
  const { data, error } = await supabase.from("suppliers").insert({ name }).select("id").single();
  if (error) return null;
  return data.id;
}

async function movement(formData: FormData, kind: "receipt" | "issue" | "damage" | "waste" | "adjustment" | "return") {
  const { supabase, error } = await gate(kind === "adjustment" ? "admin" : "record");
  if (error || !supabase) return { error };
  const pickedId = String(formData.get("materialId") ?? "").trim();
  let materialId = "";
  if (pickedId) {
    const found = await supabase.from("material_items").select("id").eq("id", pickedId).maybeSingle();
    if (found.error) return { error: found.error.message };
    if (!found.data) return { error: "Choose a material that has already been added." };
    materialId = found.data.id;
  } else {
    const materialName = String(formData.get("materialName") ?? "").trim();
    if (!materialName) return { error: "Add the material first, then choose it here." };
    const categoryChoice = String(formData.get("category") ?? "").trim();
    const category = (categoryChoice === "other" ? String(formData.get("newCategory") ?? "").trim() : categoryChoice) || null;
    if (!category) return { error: "Choose a category, or type one under Other." };
    const unit = String(formData.get("unit") ?? "").trim();
    const rule = await loadUnitRule(supabase);
    if (!acceptsUnit(rule, unit)) return { error: "Choose a unit from General settings." };
    const { data: existing } = await supabase.from("material_items").select("id").ilike("name", materialName).limit(1).maybeSingle();
    materialId = existing?.id ?? "";
    if (!materialId) {
      const { data: created, error: createError } = await supabase.from("material_items").insert({
        name: materialName,
        category,
        unit,
        unit_cost: money(formData, "price") || 0,
        storage_location: String(formData.get("location") ?? "").trim() || null,
        supplier_id: await supplierId(supabase, formData),
      }).select("id").single();
      if (createError || !created) return { error: createError?.message ?? "The material could not be saved." };
      materialId = created.id;
    }
  }
  const quantity = Number(formData.get("quantity"));
  const date = String(formData.get("date") ?? "");
  if (!materialId) return { error: "Choose a material." };
  if (!Number.isFinite(quantity) || quantity === 0) return { error: "Enter a quantity." };
  if (kind !== "adjustment" && quantity < 0) return { error: "Quantity must be greater than zero." };
  if (!date) return { error: "Choose a date." };

  const projectId = String(formData.get("projectId") ?? "");
  if ((kind === "issue" || kind === "return") && !projectId) return { error: "Choose the project for this material." };
  const hoursRaw = String(formData.get("hours") ?? "").trim();
  const hours = hoursRaw ? Number(hoursRaw) : null;
  if (hoursRaw && (!Number.isFinite(hours) || (hours ?? 0) < 0)) return { error: "Rent hours cannot be negative." };
  const location = String(formData.get("location") ?? "").trim();
  const note = String(formData.get("notes") ?? "").trim();
  const notes = [location ? `Location: ${location}` : "", hours !== null ? `Rent hours: ${hours}` : "", note].filter(Boolean).join(" · ") || null;

  const { error: insertError } = await supabase.from("material_transactions").insert({
    material_item_id: materialId,
    project_id: projectId || null,
    supplier_id: await supplierId(supabase, formData),
    kind,
    quantity,
    unit_cost: money(formData, "price"),
    txn_date: date,
    reference: String(formData.get("reference") ?? "").trim() || null,
    notes,
    allow_negative: formData.get("allowNegative") === "on",
  }).select("id").single();
  if (insertError) return { error: insertError.message };
  forgetReports();
  redirect("/materials");
}

export async function receiveMaterial(formData: FormData) {
  return movement(formData, "receipt");
}

export async function issueMaterial(formData: FormData) {
  return movement(formData, "issue");
}

export async function recordLoss(formData: FormData) {
  const kind = String(formData.get("kind") ?? "");
  if (kind !== "damage" && kind !== "waste") return { error: "Choose damaged or wasted." };
  return movement(formData, kind);
}

export async function adjustMaterial(formData: FormData) {
  return movement(formData, "adjustment");
}

export async function returnMaterial(formData: FormData) {
  return movement(formData, "return");
}
