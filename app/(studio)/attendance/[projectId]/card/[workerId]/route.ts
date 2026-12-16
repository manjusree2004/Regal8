import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Opens a worker's Emirates ID card photo. Owner / Admin only, through a link that dies in a minute.
export async function GET(_request: Request, { params }: { params: Promise<{ projectId: string; workerId: string }> }) {
  const { workerId } = await params;
  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) return new NextResponse("Supabase is not connected.", { status: 503 });
  const owner = await supabase.rpc("is_admin");
  if (owner.data !== true) return new NextResponse("Only an Owner / Admin can open an Emirates ID.", { status: 403 });
  if (!/^[0-9a-f-]{36}$/i.test(workerId)) return new NextResponse("Not found.", { status: 404 });
  const card = await admin.from("worker_ids").select("photo_path").eq("worker_id", workerId).maybeSingle();
  const path = card.data?.photo_path;
  if (!path) return new NextResponse("No card photo is saved.", { status: 404 });
  const link = await admin.storage.from("face-checks").createSignedUrl(path, 60);
  if (link.error) return new NextResponse(link.error.message, { status: 502 });
  return NextResponse.redirect(link.data.signedUrl, { headers: { "Cache-Control": "no-store" } });
}
