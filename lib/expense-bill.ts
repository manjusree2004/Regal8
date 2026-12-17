import type { SupabaseClient } from "@supabase/supabase-js";

// The bill or transfer proof of an expense: checked here, then kept in the private expense-files
// bucket under the expense's own id. Only the path goes on the row, so lists stay light.
export function readBill(data: string, name: string) {
  const type = /^data:(application\/pdf|image\/(?:jpeg|png|webp|gif));base64,/.exec(data)?.[1];
  if (!type || data.length > 3_800_000) return null;
  return { type, bytes: Buffer.from(data.slice(data.indexOf(",") + 1), "base64"), name: name.replace(/[^A-Za-z0-9._-]+/g, "-").slice(-80) || "bill" };
}

// If the file cannot be stored, the expense is taken back out, so nothing is half saved.
export async function attachBill(admin: SupabaseClient, expense: { id: string; projectId: string }, bill: NonNullable<ReturnType<typeof readBill>>) {
  const path = `${expense.projectId}/${expense.id}/${bill.name}`;
  const stored = await admin.storage.from("expense-files").upload(path, bill.bytes, { contentType: bill.type });
  const linked = stored.error ? null : await admin.from("expenses").update({ receipt_path: path }).eq("id", expense.id);
  if (linked && !linked.error) return true;
  if (!stored.error) await admin.storage.from("expense-files").remove([path]);
  await admin.from("expenses").delete().eq("id", expense.id);
  return false;
}
