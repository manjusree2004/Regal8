import { createClient } from "@/lib/supabase/server";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  if (!supabase) return new Response("Not found", { status: 404 });
  const { data } = await supabase.from("documents").select("title, current_path").eq("id", id).maybeSingle();
  const path = data?.current_path ?? "";
  if (!data || !path) return new Response("Not found", { status: 404 });
  if (path.startsWith("http://") || path.startsWith("https://")) return Response.redirect(path);

  const split = path.indexOf(",");
  if (!path.startsWith("data:") || split < 0) return new Response("Not found", { status: 404 });
  const mime = path.slice(5, split).split(";")[0] || "application/octet-stream";
  const bytes = Buffer.from(path.slice(split + 1), "base64");
  const name = (data.title || "file").replace(/["\r\n]/g, "");
  return new Response(bytes, {
    headers: {
      "Content-Type": mime,
      "Content-Disposition": `inline; filename="${name}"`,
      "Cache-Control": "private, max-age=3600",
    },
  });
}
