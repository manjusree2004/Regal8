import { NextResponse } from "next/server";
import { datedName, nameHeader } from "@/lib/file-name";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// The bill or transfer proof on an expense. The expense is read with the person's own access first,
// so only someone who can see that expense gets its file. New files sit in the private
// expense-files bucket; older ones are kept inside the row itself.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const missing = (error: string) => NextResponse.json({ error }, { status: 404 });
  const supabase = await createClient();
  if (!supabase) return missing("Supabase is not connected.");
  const { data } = await supabase.from("expenses").select("receipt_path, expense_date, description, category").eq("id", id).maybeSingle();
  const path = data?.receipt_path ?? "";
  if (!data || !path) return missing("No file is saved on this expense.");

  let type: string;
  let bytes: ArrayBuffer | Buffer;
  if (path.startsWith("data:")) {
    const split = path.indexOf(",");
    type = path.slice(5, split).split(";")[0] || "image/jpeg";
    bytes = Buffer.from(path.slice(split + 1), "base64");
  } else {
    const file = await createAdminClient()?.storage.from("expense-files").download(path);
    if (!file?.data) return missing("The file could not be read. Try again.");
    type = file.data.type || "application/octet-stream";
    bytes = await file.data.arrayBuffer();
  }
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": type,
      "Content-Disposition": nameHeader(datedName(data.expense_date, `Bill ${data.description?.trim() || data.category}`.slice(0, 80)), "inline"),
      "Cache-Control": "private, max-age=3600",
    },
  });
}
