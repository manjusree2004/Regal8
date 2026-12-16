import { uaeClock } from "@/lib/face-rules";
import { datedName, nameHeader } from "@/lib/file-name";
import { createClient } from "@/lib/supabase/server";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  if (!supabase) return new Response("Not found", { status: 404 });
  const { data } = await supabase.from("documents").select("title, current_path, created_at").eq("id", id).maybeSingle();
  const path = data?.current_path ?? "";
  if (!data || !path) return new Response("Not found", { status: 404 });
  if (path.startsWith("http://") || path.startsWith("https://")) return Response.redirect(path);

  const split = path.indexOf(",");
  if (!path.startsWith("data:") || split < 0) return new Response("Not found", { status: 404 });
  const mime = path.slice(5, split).split(";")[0] || "application/octet-stream";
  const bytes = Buffer.from(path.slice(split + 1), "base64");
  const name = datedName(uaeClock(new Date(data.created_at)).date, data.title || "File");
  return new Response(bytes, {
    headers: {
      "Content-Type": mime,
      "Content-Disposition": nameHeader(name, "inline"),
      "Cache-Control": "private, max-age=3600",
    },
  });
}
