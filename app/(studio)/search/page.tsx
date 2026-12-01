import Link from "@/components/intent-link";
import { matchesNavigation } from "@/lib/navigation";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } = await searchParams;
  const query = q.trim();
  const pages = matchesNavigation(query);
  const session = await loadStudioSession();
  const records: { href: string; label: string; detail: string }[] = [];

  if (session.signedIn && query) {
    const supabase = await createClient();
    const pattern = `%${query}%`;
    const [projects, tasks, people, materials] = await Promise.all([
      supabase!.from("projects").select("id, name, code").ilike("name", pattern).limit(8),
      supabase!.from("tasks").select("id, title").ilike("title", pattern).limit(8),
      supabase!.from("profiles").select("id, full_name, role").ilike("full_name", pattern).limit(8),
      supabase!.from("material_stock").select("id, name, code").ilike("name", pattern).limit(8),
    ]);
    for (const row of projects.data ?? []) {
      records.push({ href: "/projects", label: row.name, detail: row.code });
    }
    for (const row of tasks.data ?? []) {
      records.push({ href: "/tasks", label: row.title, detail: "Task" });
    }
    for (const row of people.data ?? []) {
      records.push({ href: "/people", label: row.full_name, detail: row.role });
    }
    for (const row of materials.data ?? []) {
      records.push({ href: `/materials/${row.id}`, label: row.name, detail: row.code ?? "Material" });
    }
  }

  return (
    <section>
      <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Search</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6f6b64]">
        {query ? `Results for “${query}”.` : "Type in the search field and press Enter."}
      </p>
      <div className="mt-5 rounded-[22px] border border-[#e6e1d8] bg-white p-5">
        <h2 className="text-sm font-semibold">Pages</h2>
        {query && pages.length === 0 ? (
          <p className="mt-3 text-sm text-[#8a857c]">No page matches that word.</p>
        ) : null}
        {!query ? <p className="mt-3 text-sm text-[#8a857c]">Search opens a page when the name matches.</p> : null}
        <ul className="mt-3 space-y-2">
          {pages.map((page) => (
            <li key={page.href}>
              <Link href={page.href} className="text-sm font-medium underline-offset-4 hover:underline">
                {page.label}
              </Link>
              <p className="text-sm text-[#8a857c]">{page.hint}</p>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-4 rounded-[22px] border border-[#e6e1d8] bg-white p-5">
        <h2 className="text-sm font-semibold">Records</h2>
        {records.length > 0 ? (
          <ul className="mt-3 space-y-2">
            {records.map((record) => (
              <li key={`${record.href}-${record.label}`}>
                <Link href={record.href} className="text-sm font-medium underline-offset-4 hover:underline">
                  {record.label}
                </Link>
                <p className="text-sm text-[#8a857c]">{record.detail}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm leading-6 text-[#6f6b64]">
            {session.signedIn && query
              ? "No projects, tasks, or people matched. Only saved database rows are searched."
              : "Project, task, and people records are not searched until Supabase is connected and you are signed in. This search does not invent results."}
          </p>
        )}
      </div>
    </section>
  );
}
