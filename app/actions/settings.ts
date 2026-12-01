"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export async function saveSettings(formData: FormData) {
  const session = await loadStudioSession();
  if (session.role !== "admin") redirect("/settings?section=studio&error=Only%20an%20admin%20can%20change%20studio%20settings.");
  const supabase = await createClient();
  if (!supabase) redirect("/settings?section=studio&error=Supabase%20is%20not%20connected.");

  const standardHours = Number(formData.get("standardHours"));
  const otMultiplier = Number(formData.get("otMultiplier"));
  const vatRate = Number(formData.get("vatRate"));
  if (!Number.isFinite(standardHours) || standardHours <= 0 || standardHours > 24) redirect("/settings?section=studio&error=Standard%20hours%20must%20be%20between%200%20and%2024.");
  if (!Number.isFinite(otMultiplier) || otMultiplier < 1 || otMultiplier > 5) redirect("/settings?section=studio&error=Overtime%20multiplier%20must%20be%20between%201%20and%205.");
  if (!Number.isFinite(vatRate) || vatRate < 0 || vatRate > 1) redirect("/settings?section=studio&error=VAT%20rate%20must%20be%20between%200%20and%201.");

  const categories = String(formData.get("categories") ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const { error } = await supabase.from("company_settings").update({
    studio_name: String(formData.get("studioName") ?? "").trim() || "REGAL 8",
    currency: String(formData.get("currency") ?? "").trim() || "AED",
    vat_rate: vatRate,
    standard_hours: standardHours,
    ot_multiplier: otMultiplier,
    allow_self_approval: formData.get("selfApproval") === "on",
    material_categories: categories,
  }).eq("id", 1);
  if (error) redirect(`/settings?section=studio&error=${encodeURIComponent(error.message)}`);
  revalidatePath("/settings");
  revalidatePath("/materials");
  revalidatePath("/attendance");
  redirect("/settings?section=studio&notice=saved");
}
