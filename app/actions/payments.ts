"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { deliverPushes } from "@/lib/alerts";
import { createClient } from "@/lib/supabase/server";
import { forgetReports } from "@/lib/reports";
import { loadStudioSession } from "@/lib/studio";
import { acceptStudioOption } from "@/lib/studio-options";
import { studioToday } from "@/lib/today";

async function gate() {
  const session = await loadStudioSession();
  if (!session.configured) return { session, supabase: null, userId: null, error: "Supabase is not connected. Nothing was saved." };
  if (!session.signedIn) return { session, supabase: null, userId: null, error: "Sign in is required. Nothing was saved." };
  if (session.role === "client_rep") return { session, supabase: null, userId: null, error: "This account cannot change payment requests." };
  const supabase = await createClient();
  return { session, supabase, userId: session.userId, error: supabase ? null : "Supabase is not connected." };
}

function amountOf(formData: FormData, name: string) {
  const amount = Number(formData.get(name));
  return Number.isFinite(amount) ? amount : Number.NaN;
}

export async function createPaymentRequest(formData: FormData) {
  const { supabase, userId, error } = await gate();
  if (error || !supabase || !userId) return { error };
  const amount = amountOf(formData, "amount");
  const title = String(formData.get("title") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  const recipientId = String(formData.get("recipientId") ?? "");
  const category = String(formData.get("category") ?? "").trim();
  if (!title || !reason || !recipientId || !Number.isFinite(amount) || amount <= 0) {
    return { error: "Enter a title, an amount, a reason, and who should receive the request." };
  }
  if (category && !(await acceptStudioOption("payment_category", category))) {
    return { error: "Choose a payment category from General settings." };
  }
  const { data, error: insertError } = await supabase
    .from("payment_requests")
    .insert({
      code: "",
      title,
      amount,
      reason,
      expense_category: category || null,
      project_id: String(formData.get("projectId") ?? "") || null,
      requester_id: userId,
      recipient_id: recipientId,
      request_on: String(formData.get("requestOn") ?? "") || studioToday(),
      due_on: String(formData.get("dueOn") ?? "") || null,
      status: "pending",
    })
    .select("id")
    .single();
  if (insertError) return { error: insertError.message };

  const file = formData.get("attachment");
  if (file instanceof File && file.size > 0) {
    const stored = await storeRequestFile(supabase, data.id, file, "attachment");
    const attached = stored.error
      ? { error: stored.error }
      : await supabase.from("payment_requests").update({ attachment_path: stored.path }).eq("id", data.id);
    if (attached.error) {
      // The request itself is saved. Staying on the form invited a second Save and a duplicate
      // request, so open the saved request and say there that the document is missing.
      forgetReports();
      revalidatePath("/finance/payments");
      revalidatePath("/finance");
      await deliverPushes();
      redirect(`/finance/payments/${data.id}?attachment=failed`);
    }
  }
  forgetReports();
  revalidatePath("/finance/payments");
  revalidatePath("/finance");
  await deliverPushes();
  redirect(`/finance/payments/${data.id}`);
}

export async function decidePaymentRequest(formData: FormData) {
  const { supabase, error } = await gate();
  if (error || !supabase) return { error };
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!id || !["approved", "rejected", "processing", "cancelled"].includes(status)) {
    return { error: "Choose a valid decision." };
  }
  const { error: updateError } = await supabase
    .from("payment_requests")
    .update({ status, decision_note: String(formData.get("note") ?? "").trim() || null })
    .eq("id", id);
  if (updateError) return { error: updateError.message };
  forgetReports();
  revalidatePath(`/finance/payments/${id}`);
  revalidatePath("/finance/payments");
  revalidatePath("/finance");
  await deliverPushes();
  return { error: null };
}

export async function savePaymentProof(formData: FormData) {
  const { supabase, userId, error } = await gate();
  if (error || !supabase || !userId) return { error };
  const id = String(formData.get("id") ?? "");
  const paidAmount = amountOf(formData, "paidAmount");
  const paidOn = String(formData.get("paidOn") ?? "");
  const method = String(formData.get("method") ?? "").trim();
  const file = formData.get("proof");
  if (!id || !paidOn || !method || !Number.isFinite(paidAmount) || paidAmount <= 0) {
    return { error: "Enter the amount paid, the date, and the method." };
  }
  if (!(file instanceof File) || file.size === 0) return { error: "Choose the payment screenshot." };
  if (file.size > 5_000_000) return { error: "The screenshot must be under 5 MB." };
  const allowed = new Map([
    ["image/jpeg", "jpg"],
    ["image/png", "png"],
    ["image/webp", "webp"],
  ]);
  const extension = allowed.get(file.type);
  if (!extension) return { error: "Upload a JPEG, PNG, or WebP screenshot." };

  const path = `${id}/proof-${crypto.randomUUID()}.${extension}`;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const uploaded = await supabase.storage.from("payment-proofs").upload(path, bytes, {
    contentType: file.type,
    upsert: false,
  });
  if (uploaded.error) return { error: uploaded.error.message };

  const { error: updateError } = await supabase
    .from("payment_requests")
    .update({
      proof_path: path,
      paid_amount: paidAmount,
      paid_on: paidOn,
      payment_method: method,
      payment_reference: String(formData.get("reference") ?? "").trim() || null,
      payer_id: userId,
      status: "paid",
      decision_note: String(formData.get("note") ?? "").trim() || null,
    })
    .eq("id", id);
  if (updateError) return { error: updateError.message };
  forgetReports();
  revalidatePath(`/finance/payments/${id}`);
  revalidatePath("/finance");
  revalidatePath("/finance/transactions");
  revalidatePath("/projects", "layout"); // a paid request counts in its project's spend
  revalidatePath("/reports");
  await deliverPushes();
  return { error: null };
}

export async function confirmPayment(formData: FormData) {
  const { supabase, error } = await gate();
  if (error || !supabase) return { error };
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Choose a payment request." };
  const { error: updateError } = await supabase.from("payment_requests").update({ status: "paid" }).eq("id", id);
  if (updateError) return { error: updateError.message };
  forgetReports();
  revalidatePath(`/finance/payments/${id}`);
  revalidatePath("/finance");
  revalidatePath("/finance/transactions");
  revalidatePath("/projects", "layout"); // a paid request counts in its project's spend
  revalidatePath("/reports");
  await deliverPushes();
  return { error: null };
}

async function storeRequestFile(
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>,
  id: string,
  file: File,
  prefix: string,
) {
  if (file.size > 5_000_000) return { error: "The file must be under 5 MB.", path: null as string | null };
  const allowed = new Map([
    ["image/jpeg", "jpg"],
    ["image/png", "png"],
    ["image/webp", "webp"],
    ["application/pdf", "pdf"],
  ]);
  const extension = allowed.get(file.type);
  if (!extension) return { error: "Upload a JPEG, PNG, WebP, or PDF.", path: null as string | null };
  // Storage only accepts a request document whose SECOND folder is "attachment.<something>"
  // (policy payment_request_attachment_insert). "<id>/attachment.<uuid>.pdf" has no second
  // folder, so every document was refused; "<id>/attachment.<uuid>/document.pdf" matches.
  const path = `${id}/${prefix}.${crypto.randomUUID()}/document.${extension}`;
  const uploaded = await supabase.storage.from("payment-proofs").upload(path, new Uint8Array(await file.arrayBuffer()), {
    contentType: file.type,
    upsert: false,
  });
  if (uploaded.error) return { error: uploaded.error.message, path: null as string | null };
  return { error: null as string | null, path };
}
