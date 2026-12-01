import Link from "@/components/intent-link";
import { adjustMaterial, issueMaterial, receiveMaterial, recordLoss, returnMaterial } from "@/app/actions/materials";
import { MovementForm } from "@/components/movement-form";
import { ActionMenu, ModuleBar } from "@/components/module-nav";
import { isLowStock, loadMaterialCentre, unitLabel } from "@/lib/materials";
import { money, qty } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function MaterialsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; stock?: string; record?: string; project?: string }>;
}) {
  const filters = await searchParams;
  const record = ["receive", "issue", "return", "loss", "adjust"].includes(filters.record ?? "") ? filters.record! : "";
  const data = await loadMaterialCentre(filters);
  const { access } = data;
  const choices = data.catalog.map((item) => ({
    id: item.id,
    label: `${item.name} · ${qty(item.available_qty)} ${unitLabel(item.unit)} on hand`,
  }));

  if (!access.session.configured) return <Blocked title="Materials" body="Supabase is not connected. Stock will appear here after the database is connected." />;
  if (!access.session.signedIn) return <Blocked title="Materials" body="Sign in to open studio stock." />;
  if (!access.view) return <Blocked title="Materials" body="Material stock, prices, and suppliers are internal. This account cannot open them." />;

  const stockValue = data.items.reduce((sum, item) => sum + item.available_qty * (item.unit_cost ?? 0), 0);
  const priced = data.items.some((item) => item.unit_cost !== null);

  return (
    <section className="space-y-4">
      <ModuleBar title="Materials" note="Add a material once. When it arrives, receive stock into that material. Issue, return, and waste stay under More.">
        {access.admin ? (
          <Link href="/materials/new" className="inline-flex h-11 items-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white">
            Add material
          </Link>
        ) : null}
        {access.record ? (
          <Link href="/materials?record=receive" className="inline-flex h-11 items-center rounded-full bg-[#2f7d57] px-4 text-sm text-white">
            Receive stock
          </Link>
        ) : null}
        {access.record ? (
          <ActionMenu
            label="More"
            items={[
              { href: "/materials?record=issue", label: "Issue to a project" },
              { href: "/materials?record=return", label: "Return from a project" },
              { href: "/materials?record=loss", label: "Damage or waste" },
              ...(access.admin ? [{ href: "/materials?record=adjust", label: "Adjust stock" }] : []),
              { href: "/materials/suppliers", label: "Suppliers" },
              { href: "/materials/consumption", label: "Project use" },
            ]}
          />
        ) : null}
      </ModuleBar>
      {record && access.record ? (
        <div id="record-form">
          {record === "receive" ? (
            <MovementForm title="Receive stock" description="Choose a material that is already in the list, then enter how much arrived." action={receiveMaterial} categories={data.categories} suppliers={data.suppliers} materials={choices} />
          ) : null}
          {record === "issue" ? (
            <MovementForm title="Issue to a project" description="Choose the material and the project, then enter how much left the store." action={issueMaterial} categories={data.categories} suppliers={data.suppliers} materials={choices} projects={data.projects} presetProject={filters.project} showProject />
          ) : null}
          {record === "return" ? (
            <MovementForm title="Return from a project" description="Choose the material coming back and the project it left." action={returnMaterial} categories={data.categories} suppliers={data.suppliers} materials={choices} projects={data.projects} presetProject={filters.project} showProject />
          ) : null}
          {record === "loss" ? (
            <MovementForm title="Damage or waste" description="Choose the material and say whether it was damaged or wasted." action={recordLoss} categories={data.categories} suppliers={data.suppliers} materials={choices} projects={data.projects} showProject showKind />
          ) : null}
          {record === "adjust" && access.admin ? (
            <MovementForm title="Adjust stock" description="Choose the material and correct the quantity. Use a minus to reduce it." action={adjustMaterial} categories={data.categories} suppliers={data.suppliers} materials={choices} allowNegative />
          ) : null}
          {record === "adjust" && !access.admin ? <p className="text-sm text-[#6f6b64]">Only an admin can adjust stock.</p> : null}
        </div>
      ) : null}
      {data.error ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">{data.error}</p> : null}

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Stat label="Materials" value={String(data.items.length)} />
        <Stat label="Low stock" value={String(data.lowCount)} href="/materials?stock=low" />
        <Stat label="Categories" value={data.categories.length === 0 ? "None yet" : String(data.categories.length)} />
        {access.money ? <Stat label="Stock value" value={priced ? money(stockValue) : "No priced stock"} /> : <Stat label="Stock value" value="Hidden" />}
      </div>

      <form action="/materials" className="grid gap-3 rounded-[22px] border border-[#e6e1d8] bg-white p-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.4fr_auto] lg:items-end">
        {record ? <input type="hidden" name="record" value={record} /> : null}
        <label className="text-sm text-[#6f6b64]">
          Category
          <select name="category" defaultValue={filters.category ?? ""} className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]">
            <option value="">All categories</option>
            {data.categories.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
        </label>
        <label className="text-sm text-[#6f6b64]">
          Stock
          <select name="stock" defaultValue={filters.stock === "low" ? "low" : ""} className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]">
            <option value="">All stock</option>
            <option value="low">Low stock</option>
          </select>
        </label>
        <label className="text-sm text-[#6f6b64] sm:col-span-2 lg:col-span-1">
          Search
          <input name="q" defaultValue={filters.q ?? ""} placeholder="Name, code, location" className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]" />
        </label>
        <button className="h-11 rounded-full bg-[#1c1c1a] px-5 text-sm text-white">Search</button>
      </form>

      {data.items.length === 0 ? (
        <p className="rounded-[22px] border border-[#e6e1d8] bg-white px-5 py-10 text-sm text-[#8a857c]">
          {data.error ? "Materials could not be read." : "No materials match. Add one, then receive stock into it."}
        </p>
      ) : (
        <ul className="divide-y divide-[#f0ece6] overflow-hidden rounded-[22px] border border-[#e6e1d8] bg-white">
          {data.items.map((item) => (
            <li key={item.id}>
              <Link href={`/materials/${item.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#fbf9f6]">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{item.name}</span>
                  <span className="mt-0.5 block truncate text-sm text-[#6f6b64]">
                    {item.category || "No category"}
                    {item.code ? ` · ${item.code}` : ""}
                    {item.storage_location ? ` · ${item.storage_location}` : ""}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-sm font-medium">{qty(item.available_qty)} {unitLabel(item.unit)}</span>
                  {isLowStock(item) ? <span className="text-xs text-[#8a4032]">Low</span> : <span className="text-xs text-[#2f7d57]">In stock</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Stat({ label, value, href }: { label: string; value: string; href?: string }) {
  const className = "rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3";
  const body = (
    <>
      <span className="block text-xs text-[#8a857c]">{label}</span>
      <span className="mt-1 block text-lg font-semibold">{value}</span>
    </>
  );
  return href ? <Link href={href} className={className}>{body}</Link> : <div className={className}>{body}</div>;
}

function Blocked({ title, body }: { title: string; body: string }) {
  return (
    <section>
      <h1 className="text-[32px] font-semibold tracking-[-0.03em]">{title}</h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-[#6f6b64]">{body}</p>
    </section>
  );
}
