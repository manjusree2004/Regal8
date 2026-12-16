"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export async function saveSettings(formData: FormData) {
  const session = await loadStudioSession();
  if (session.role !== "admin") redirect("/settings/application?error=Only%20an%20admin%20can%20change%20studio%20settings.");
  const supabase = await createClient();
  if (!supabase) redirect("/settings/application?error=Supabase%20is%20not%20connected.");

  const studioName = String(formData.get("studioName") ?? "").trim();
  const currency = String(formData.get("currency") ?? "").trim().toUpperCase();
  const standardHours = Number(formData.get("standardHours"));
  const otMultiplier = Number(formData.get("otMultiplier"));
  const vatRate = Number(formData.get("vatRate"));
  if (!studioName || studioName.length > 80) redirect("/settings/application?error=Enter%20a%20studio%20name.");
  if (!/^[A-Z]{3}$/.test(currency)) redirect("/settings/application?error=Currency%20must%20be%20a%203-letter%20code.");
  if (!Number.isFinite(standardHours) || standardHours <= 0 || standardHours > 24) redirect("/settings/application?error=Standard%20hours%20must%20be%20between%200%20and%2024.");
  if (!Number.isFinite(otMultiplier) || otMultiplier < 1 || otMultiplier > 5) redirect("/settings/application?error=Overtime%20multiplier%20must%20be%20between%201%20and%205.");
  if (!Number.isFinite(vatRate) || vatRate < 0 || vatRate > 1) redirect("/settings/application?error=VAT%20rate%20must%20be%20between%200%20and%201.");

  const categories = linesFrom(formData.get("categories"));
  const { error } = await supabase.from("company_settings").update({
    studio_name: studioName,
    currency,
    vat_rate: vatRate,
    standard_hours: standardHours,
    ot_multiplier: otMultiplier,
    allow_self_approval: formData.get("selfApproval") === "on",
    material_categories: categories,
  }).eq("id", 1);
  if (error) redirect(`/settings/application?error=${encodeURIComponent(error.message)}`);
  if (formData.has("units")) {
    const units = linesFrom(formData.get("units"));
    const unitUpdate = await supabase.from("company_settings").update({ material_units: units }).eq("id", 1);
    if (unitUpdate.error) {
      const missing = /material_units|schema cache|does not exist/i.test(unitUpdate.error.message);
      redirect(`/settings/application?error=${encodeURIComponent(missing ? "Studio settings were saved. The unit list is not on the database yet. Run migration 0023 once in Supabase, then save the units." : unitUpdate.error.message)}`);
    }
  }
  revalidatePath("/settings");
  revalidatePath("/settings/application");
  revalidatePath("/materials");
  revalidatePath("/attendance");
  redirect("/settings/application?notice=saved");
}

function linesFrom(value: FormDataEntryValue | null) {
  return [...new Set(String(value ?? "").split("\n").map((line) => line.trim()).filter(Boolean))].slice(0, 80);
}
