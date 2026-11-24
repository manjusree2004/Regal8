import type { ReactNode } from "react";
import Link from "next/link";
import { isLowStock, loadMaterialCentre, unitLabel } from "@/lib/materials";
import { money, qty } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function MaterialsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; stock?: string }>;
}) {
  const filters = await searchParams;
  const data = await loadMaterialCentre(filters);
  const { access } = data;

  if (!access.session.configured) return <Blocked title="Materials" body="Supabase is not connected. Stock will appear here after the database is connected." />;
  if (!access.session.signedIn) return <Blocked title="Materials" body="Sign in to open studio stock." />;
  if (!access.view) return <Blocked title="Materials" body="Material stock, prices, and suppliers are internal. This account cannot open them." />;

  const stockValue = data.items.reduce((sum, item) => sum + item.available_qty * (item.unit_cost ?? 0), 0);
  const priced = data.items.some((item) => item.unit_cost !== null);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Materials</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6f6b64]">
            Studio stock, receipts, issues, returns, and losses. Prices stay hidden unless this account can see them.
          </p>
        </div>
        {access.admin ? <Link href="/materials/new" className="rounded-full bg-[#1c1c1a] px-4 py-2 text-sm text-white">Add material</Link> : null}
      </div>
      {data.error ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">{data.error}</p> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Materials" value={String(data.items.length)} />
        <Stat label="Low stock" value={String(data.lowCount)} href="/materials?stock=low" />
        <Stat label="Categories" value={data.categories.length === 0 ? "None yet" : String(data.categories.length)} />
        {access.money ? <Stat label="Stock value" value={priced ? money(stockValue) : "No priced stock"} /> : <Stat label="Stock value" value="Hidden" />}
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        <Chip href="/materials" current={!filters.category && filters.stock !== "low"}>All</Chip>
        <Chip href="/materials?stock=low" current={filters.stock === "low"}>Low</Chip>
        {data.categories.map((category) => (
          <Chip key={category} href={`/materials?category=${encodeURIComponent(category)}`} current={filters.category === category}>{category}</Chip>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 text-sm">
        {access.record ? <Link className="rounded-full border border-[#e6e1d8] bg-white px-4 py-2" href="/materials/receive">Receive</Link> : null}
        {access.record ? <Link className="rounded-full border border-[#e6e1d8] bg-white px-4 py-2" href="/materials/issue">Issue</Link> : null}
        {access.record ? <Link className="rounded-full border border-[#e6e1d8] bg-white px-4 py-2" href="/materials/return">Return</Link> : null}
        {access.record ? <Link className="rounded-full border border-[#e6e1d8] bg-white px-4 py-2" href="/materials/loss">Damage or waste</Link> : null}
        {access.admin ? <Link className="rounded-full border border-[#e6e1d8] bg-white px-4 py-2" href="/materials/adjust">Adjust</Link> : null}
        {access.suppliers ? <Link className="rounded-full border border-[#e6e1d8] bg-white px-4 py-2" href="/materials/suppliers">Suppliers</Link> : null}
        <Link className="rounded-full border border-[#e6e1d8] bg-white px-4 py-2" href="/materials/consumption">Project use</Link>
      </div>

      <form action="/materials" className="grid gap-3 rounded-[22px] border border-[#e6e1d8] bg-white p-4 sm:grid-cols-[1fr_auto]">
        <label className="text-sm text-[#6f6b64]">
          Search
          <input name="q" defaultValue={filters.q ?? ""} placeholder="Name, code, location" className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]" />
        </label>
        <button className="h-12 self-end rounded-full bg-[#1c1c1a] px-5 text-sm text-white">Search</button>
      </form>

      {data.items.length === 0 ? (
        <p className="rounded-[22px] border border-[#e6e1d8] bg-white px-5 py-12 text-sm text-[#8a857c]">
          {data.error ? "Materials could not be read." : "No materials match. Add one when you are ready to track stock."}
        </p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {data.items.map((item) => {
            const level = item.minimum_qty > 0 ? Math.min(item.available_qty / (item.minimum_qty * 2), 1) : item.available_qty > 0 ? 1 : 0;
            return (
              <li key={item.id}>
                <Link href={`/materials/${item.id}`} className="block rounded-[22px] border border-[#e6e1d8] bg-white p-5 hover:border-[#d9d3c8]">
                  <span className="flex items-start justify-between gap-3">
                    <span>
                      <span className="text-xs tracking-[0.14em] text-[#8a857c]">{item.code}</span>
                      <span className="mt-1 block text-lg font-semibold">{item.name}</span>
                    </span>
                    {isLowStock(item) ? <span className="rounded-full bg-[#f6e8e4] px-3 py-1 text-xs text-[#8a4032]">Low</span> : <span className="rounded-full bg-[#e7f2ec] px-3 py-1 text-xs text-[#2f7d57]">In stock</span>}
                  </span>
                  <span className="mt-4 block h-2 overflow-hidden rounded-full bg-[#f3f0ea]">
                    <span className="block h-full rounded-full bg-[#a68456]" style={{ width: `${Math.max(level * 100, item.available_qty > 0 ? 8 : 0)}%` }} />
                  </span>
                  <span className="mt-3 block text-sm text-[#6f6b64]">
                    {qty(item.available_qty)} {unitLabel(item.unit)} on hand · minimum {qty(item.minimum_qty)}
                  </span>
                  <span className="mt-1 block text-sm text-[#8a857c]">
                    {item.category || "No category"}
                    {item.storage_location ? ` · ${item.storage_location}` : ""}
                    {item.unit_cost !== null ? ` · ${money(item.unit_cost)} each` : ""}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Stat({ label, value, href }: { label: string; value: string; href?: string }) {
  const className = "rounded-[22px] border border-[#e6e1d8] bg-white px-5 py-4";
  const body = (
    <>
      <span className="block text-sm text-[#8a857c]">{label}</span>
      <span className="mt-1 block text-xl font-semibold">{value}</span>
    </>
  );
  return href ? <Link href={href} className={className}>{body}</Link> : <div className={className}>{body}</div>;
}

function Chip({ href, current, children }: { href: string; current: boolean; children: ReactNode }) {
  return (
    <Link href={href} className={`shrink-0 rounded-full px-4 py-2 text-sm ${current ? "bg-[#1c1c1a] text-white" : "border border-[#e6e1d8] bg-white text-[#6f6b64]"}`}>
      {children}
    </Link>
  );
}

function Blocked({ title, body }: { title: string; body: string }) {
  return (
    <section>
      <h1 className="text-[32px] font-semibold tracking-[-0.03em]">{title}</h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-[#6f6b64]">{body}</p>
    </section>
  );
}
