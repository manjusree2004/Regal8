import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

// The bill or receipt attached to an expense. The expense is read with the person's own
// access first, so only someone who can see that expense gets its file.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await loadStudioSession();
  if (!session.signedIn) return NextResponse.json({ error: "Sign in is required." }, { status: 401 });
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "Supabase is not connected." }, { status: 500 });
  const { data } = await supabase.from("expenses").select("receipt_path").eq("id", id).maybeSingle();
  if (!data?.receipt_path) return NextResponse.json({ error: "No document is attached." }, { status: 404 });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "Storage is not connected." }, { status: 500 });
  const file = await admin.storage.from("expense-files").download(data.receipt_path);
  if (file.error || !file.data) return NextResponse.json({ error: "The document could not be read." }, { status: 404 });
  const name = data.receipt_path.split("/").pop() ?? "document";
  return new NextResponse(new Uint8Array(await file.data.arrayBuffer()), {
    headers: {
      "Content-Type": file.data.type || "application/octet-stream",
      "Content-Disposition": `attachment; filename="${name.replace(/"/g, "")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
