"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";
import { isStudioListKey } from "@/lib/studio-options";

const page = "/settings/application/lists";

function fail(message: string): never {
  redirect(`${page}?error=${encodeURIComponent(message)}`);
}

function refresh() {
  revalidatePath(page);
  revalidatePath("/settings/application");
  revalidatePath("/attendance", "layout");
  revalidatePath("/finance/payments/new");
  revalidatePath("/projects", "layout");
  revalidatePath("/resources");
  revalidatePath("/tasks", "layout");
}

export async function saveStudioOption(formData: FormData) {
  const session = await loadStudioSession();
  if (session.role !== "admin") fail("Only an admin can change these lists.");
  const supabase = await createClient();
  if (!supabase) fail("Supabase is not connected.");
  const listKey = String(formData.get("listKey") ?? "");
  if (!isStudioListKey(listKey)) fail("Choose a list.");
  const intent = String(formData.get("intent") ?? "add");
  const id = String(formData.get("id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim().replace(/\s+/g, " ");
  if ((intent === "add" || intent === "rename") && (!name || name.length > 80)) fail("Enter a name of 80 characters or fewer.");

  const existing = await supabase.from("studio_options").select("id, name, active, protected").eq("list_key", listKey);
  if (existing.error) {
    const missing = /studio_options|schema cache|does not exist|could not find/i.test(existing.error.message);
    fail(missing ? "These lists are not on the database yet. Run migration 0024 once in Supabase, then try again." : existing.error.message);
  }
  const rows = existing.data ?? [];
  if (rows.length >= 80 && intent === "add") fail("This list already has 80 entries.");
  const duplicate = rows.some((row) => row.name.trim().toLowerCase() === name.toLowerCase() && row.id !== id);
  if ((intent === "add" || intent === "rename") && duplicate) fail("That name is already on this list.");

  if (intent === "add") {
    const inserted = await supabase.from("studio_options").insert({ list_key: listKey, name, active: true, protected: false });
    if (inserted.error) fail(inserted.error.message);
  } else {
    const row = rows.find((item) => item.id === id);
    if (!row) fail("That entry is no longer on the list.");
    if (row.protected) fail("Photographs is used by site photos and cannot be changed.");
    if (intent === "rename") {
      const updated = await supabase.from("studio_options").update({ name }).eq("id", id).eq("list_key", listKey);
      if (updated.error) fail(updated.error.message);
    } else if (intent === "deactivate" || intent === "activate") {
      const updated = await supabase.from("studio_options").update({ active: intent === "activate" }).eq("id", id).eq("list_key", listKey);
      if (updated.error) fail(updated.error.message);
    } else if (intent === "delete") {
      const removed = await supabase.from("studio_options").delete().eq("id", id).eq("list_key", listKey).eq("protected", false);
      if (removed.error) fail(removed.error.message);
    } else {
      fail("Choose an action.");
    }
  }

  refresh();
  redirect(`${page}?notice=saved`);
}
