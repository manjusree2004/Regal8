import Link from "@/components/intent-link";
import { loadMaterialCentre } from "@/lib/materials";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function SuppliersPage() {
  const data = await loadMaterialCentre();
  if (!data.access.suppliers) {
    return <p className="text-sm text-[#6f6b64]">Supplier details are hidden for this account.</p>;
  }
  const supabase = data.access.session.signedIn ? await createClient() : null;
  const { data: rows, error } = supabase
    ? await supabase.from("suppliers").select("id, name, phone, email, notes").eq("active", true).order("name")
    : { data: [], error: null };

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Suppliers</h1>
          <p className="mt-2 text-sm text-[#6f6b64]">People and companies the studio buys materials from.</p>
        </div>
        {data.access.admin ? (
          <Link href="/materials/suppliers/new" className="inline-flex h-11 items-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white">Add supplier</Link>
        ) : null}
      </div>
      {error ? <p className="mt-4 text-sm text-[#8a4032]">{error.message}</p> : null}
      {(rows ?? []).length === 0 ? (
        <p className="mt-6 text-sm text-[#8a857c]">No suppliers have been saved.</p>
      ) : (
        <ul className="mt-5 grid gap-3 md:grid-cols-2">
          {(rows ?? []).map((supplier) => (
            <li key={supplier.id} className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
              <p className="font-semibold">{supplier.name}</p>
              <p className="mt-2 text-sm text-[#6f6b64]">
                {supplier.phone || "No phone"} · {supplier.email || "No email"}
              </p>
              {supplier.notes ? <p className="mt-2 text-sm text-[#8a857c]">{supplier.notes}</p> : null}
            </li>
          ))}
        </ul>
      )}
      <Link href="/materials" className="mt-5 inline-block text-sm underline-offset-4 hover:underline">Back to materials</Link>
    </section>
  );
}
