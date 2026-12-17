"use server";

import { revalidatePath } from "next/cache";
import { ownerBooksDescription } from "@/lib/finance-books";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { forgetReports } from "@/lib/reports";
import { loadStudioSession } from "@/lib/studio";

const kinds = ["task", "expense", "receipt", "document", "equipment", "snag", "payment", "supplier", "material"] as const;

type Kind = (typeof kinds)[number];

export async function deleteStudioRecord(formData: FormData) {
  const session = await loadStudioSession();
  if (!session.configured || !session.signedIn) return { error: "Sign in is required. Nothing was removed." };
  if (session.role !== "admin") return { error: "Only an admin can delete this." };
  const kind = String(formData.get("kind") ?? "") as Kind;
  const id = String(formData.get("id") ?? "");
  if (formData.get("confirm") !== "delete") return { error: "Confirm the deletion. Nothing was removed." };
  if (!kinds.includes(kind) || !id) return { error: "Choose a saved record." };

  const supabase = await createClient();
  if (!supabase) return { error: "Supabase is not connected." };
  const admin = createAdminClient();

  let bill = "";
  if (kind === "expense") {
    const { data, error } = await supabase.from("expenses").select("description, receipt_path").eq("id", id).maybeSingle();
    if (error) return { error: error.message };
    if (!data) return { error: "That expense is already gone." };
    if (data.description === ownerBooksDescription) return { error: "The project books stay with the project." };
    if (data.receipt_path && !data.receipt_path.startsWith("data:")) bill = data.receipt_path;
  }

  if (kind === "payment" || kind === "snag") {
    if (!admin) return { error: "This delete needs the studio connection. Nothing was removed." };
    if (kind === "payment") {
      const { data } = await admin.from("payment_requests").select("proof_path, attachment_path").eq("id", id).maybeSingle();
      const paths = [data?.proof_path, data?.attachment_path].filter((path): path is string => Boolean(path));
      if (paths.length > 0) await admin.storage.from("payment-proofs").remove(paths);
    } else {
      const { data } = await admin.from("snag_files").select("file_path").eq("snag_id", id);
      const paths = (data ?? []).map((row) => row.file_path).filter(Boolean);
      if (paths.length > 0) await admin.storage.from("snag-files").remove(paths);
    }
  }

  const table = {
    task: "tasks",
    expense: "expenses",
    receipt: "client_receipts",
    document: "documents",
    equipment: "equipment_items",
    snag: "snags",
    payment: "payment_requests",
    supplier: "suppliers",
    material: "material_items",
  }[kind];
  const client = kind === "payment" || kind === "snag" ? admin : supabase;
  if (!client) return { error: "This delete needs the studio connection. Nothing was removed." };
  const { error } = await client.from(table).delete().eq("id", id);
  if (error) {
    if (/foreign key|23503|restrict/i.test(error.message)) {
      return { error: "This is still tied to other records, so it was left in place." };
    }
    return { error: error.message };
  }

  if (kind === "task") {
    revalidatePath("/tasks");
  }
  if (bill) await admin?.storage.from("expense-files").remove([bill]);
  if (kind === "expense" || kind === "receipt") {
    revalidatePath("/finance");
    revalidatePath("/finance/transactions");
  }
  if (kind === "document" || kind === "equipment") revalidatePath("/resources");
  if (kind === "payment") {
    revalidatePath("/finance");
    revalidatePath("/finance/payments");
    revalidatePath("/finance/transactions");
  }
  if (kind === "supplier" || kind === "material") {
    revalidatePath("/materials");
    revalidatePath("/materials/suppliers");
  }
  if (kind === "task" || kind === "expense" || kind === "receipt" || kind === "payment" || kind === "snag" || kind === "material") forgetReports();
  if (kind === "snag") revalidatePath("/projects", "layout");
  revalidatePath("/projects", "layout");
  return { error: null };
}
