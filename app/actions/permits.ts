"use server";

import { revalidatePath } from "next/cache";
import { permitStates, permitSteps } from "@/lib/permit-process";
import { storeProjectFile } from "@/lib/project-files";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

const day = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);

// Who may save, and who may see the fee, is decided by save_permit_step in the database (0028).
export async function savePermitStep(formData: FormData): Promise<{ error: string | null }> {
  const session = await loadStudioSession();
  const supabase = session.signedIn ? await createClient() : null;
  if (!supabase) return { error: "Sign in is required. Nothing was saved." };
  const text = (name: string) => String(formData.get(name) ?? "").trim();
  const projectId = text("projectId");
  const step = permitSteps.find((item) => item.no === Number(text("step")));
  const state = permitStates.find((item) => item.value === text("state"))?.value;
  if (!projectId || !step || !state) return { error: "Choose a permit step and its status." };
  const fee = text("fee");
  if (fee && !/^\d{1,9}(\.\d{1,2})?$/.test(fee)) return { error: "Enter the fee as a number, like 200 or 200.50." };
  if (text("reference").length > 80 || text("note").length > 500) return { error: "Shorten the reference or the note." };

  let documentId = text("documentId") || null;
  let added: string | null = null;
  if (text("file")) {
    const stored = await storeProjectFile(supabase, { projectId, category: "permits", title: text("fileName") || `Permit step ${step.no}`, fileName: text("fileName") || `Permit step ${step.no}`, file: text("file") });
    if (stored.error) return { error: stored.error };
    documentId = added = stored.id;
  }
  const { error } = await supabase.rpc("save_permit_step", {
    p_project: projectId, p_step: step.no, p_state: state, p_due: day(text("dueOn")), p_done: day(text("doneOn")),
    p_reference: text("reference") || null, p_note: text("note") || null, p_document: documentId, p_fee: fee ? Number(fee) : null,
  });
  if (error) {
    if (added) await supabase.from("documents").delete().eq("id", added);
    return { error: /save_permit_step/.test(error.message) ? "Apply database migration 0028_permit_steps.sql first. Nothing was saved." : error.message };
  }
  revalidatePath(`/projects/${projectId}`);
  return { error: null };
}
