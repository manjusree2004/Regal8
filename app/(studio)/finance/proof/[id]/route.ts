import { createClient } from "@/lib/supabase/server";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  if (!supabase) return new Response("Not found", { status: 404 });
  const { data } = await supabase.from("expenses").select("receipt_path").eq("id", id).maybeSingle();
  const path = data?.receipt_path ?? "";
  const split = path.indexOf(",");
  if (!path.startsWith("data:image/") || split < 0) return new Response("Not found", { status: 404 });
  const mime = path.slice(5, split).split(";")[0] || "image/jpeg";
  const bytes = Buffer.from(path.slice(split + 1), "base64");
  return new Response(bytes, {
    headers: {
      "Content-Type": mime,
      "Cache-Control": "private, max-age=3600",
    },
  });
}
