"use server";

import { createClient } from "@/lib/supabase/server";

export async function markNoticeRead(id: string) {
  if (!id) return;
  const supabase = await createClient();
  if (!supabase) return;
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id);
}
