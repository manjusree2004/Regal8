import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

export default async function ResourcesPage() {
  const session = await loadStudioSession();
  if (!session.configured || !session.signedIn) {
    return (
      <section>
        <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Resources</h1>
        <p className="mt-3 text-sm text-[#6f6b64]">Sign in to see drawings, equipment, and stock.</p>
      </section>
    );
  }
  const supabase = await createClient();
  const [files, equipment, stock] = supabase
    ? await Promise.all([
        supabase.from("documents").select("id", { count: "exact", head: true }).eq("archived", false),
        supabase.from("equipment_items").select("ownership"),
        supabase.from("material_stock").select("id", { count: "exact", head: true }),
      ])
    : [null, null, null];
  const equipmentRows = equipment && "data" in equipment ? equipment.data ?? [] : [];
  const owned = equipmentRows.filter((row) => row.ownership === "owned").length;
  const rented = equipmentRows.filter((row) => row.ownership === "rented").length;

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Resources</h1>
        <p className="mt-2 text-sm text-[#6f6b64]">Drawings, equipment, and studio stock.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Tile href="/resources/upload" label="Drawings and files" value={files && "count" in files ? String(files.count ?? 0) : "—"} note="Uploaded documents" tone="#1c1c1a" />
        <Tile href="/materials" label="Studio stock" value={stock && "count" in stock ? String(stock.count ?? 0) : "—"} note="Materials on hand" tone="#a68456" />
        <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
          <p className="text-sm text-[#8a857c]">Equipment</p>
          <p className="mt-2 text-4xl font-semibold tracking-[-0.04em]">{equipmentRows.length}</p>
          <div className="mt-4 space-y-2">
            <Bar label="Owned" value={owned} total={Math.max(equipmentRows.length, 1)} colour="#1c1c1a" />
            <Bar label="Rented" value={rented} total={Math.max(equipmentRows.length, 1)} colour="#2f7d57" />
          </div>
        </article>
      </div>
    </section>
  );
}

function Tile({ href, label, value, note, tone }: { href: string; label: string; value: string; note: string; tone: string }) {
  const width = value === "—" || value === "0" ? 8 : 100;
  return (
    <Link href={href} className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
      <p className="text-sm text-[#8a857c]">{label}</p>
      <p className="mt-2 text-4xl font-semibold tracking-[-0.04em]">{value}</p>
      <p className="mt-1 text-sm text-[#6f6b64]">{note}</p>
      <div className="mt-5 h-2 overflow-hidden rounded-full bg-[#f3efe8]">
        <div className="h-full rounded-full" style={{ width: `${width}%`, background: tone }} />
      </div>
    </Link>
  );
}

function Bar({ label, value, total, colour }: { label: string; value: number; total: number; colour: string }) {
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span className="font-medium">{value}</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#f3efe8]">
        <div className="h-full rounded-full" style={{ width: `${Math.round((value / total) * 100)}%`, background: colour }} />
      </div>
    </div>
  );
}
