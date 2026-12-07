import Link from "@/components/intent-link";
import { notFound } from "next/navigation";
import { AssignEveryProjectButton, DeleteMemberButton, RemoveProjectButton } from "@/components/member-actions";
import { MemberAccessForm, MemberProjectForm } from "@/components/member-editor";
import { DataTable, SpecTable } from "@/components/studio-table";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

export default async function MemberPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { id } = await params;
  const { notice } = await searchParams;
  const session = await loadStudioSession();
  if (session.role !== "admin") return <p className="text-sm text-[#6f6b64]">Only an admin can change members.</p>;
  const supabase = await createClient();
  if (!supabase) return <p className="text-sm text-[#6f6b64]">Supabase is not connected.</p>;

  const [{ data: person }, projects, memberships] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email, role, active").eq("id", id).maybeSingle(),
    supabase.from("projects").select("id, name").order("name"),
    supabase.from("project_members").select("project_id, assignment, can_view_wages, can_view_costs").eq("user_id", id),
  ]);
  if (!person) notFound();
  const names = new Map((projects.data ?? []).map((project) => [project.id, project.name]));
  const self = session.userId === person.id;

  return (
    <section className="max-w-2xl space-y-4">
      <Link href="/people" className="text-sm text-[#6f6b64] underline-offset-4 hover:underline">All members</Link>
      <h1 className="text-[32px] font-semibold tracking-[-0.03em]">{person.full_name}</h1>
      {notice ? <p className="rounded-2xl border border-[#d7eadf] bg-[#e7f3ec] px-4 py-3 text-sm text-[#2f7d57]">Saved. The table below is the current record.</p> : null}
      <SpecTable
        rows={[
          { label: "Email", value: person.email || "No email saved" },
          { label: "Role", value: person.role.replaceAll("_", " ") },
          { label: "Access", value: person.active ? "Active" : "Inactive" },
        ]}
      />
      <MemberAccessForm userId={person.id} role={person.role} active={person.active} self={self} />

      <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
        <h2 className="text-lg font-semibold">Project access</h2>
        <div className="mt-3">
          <DataTable
            columns={["Project", "Assignment", "Wages", "Costs", ""]}
            empty="Not assigned to a project yet."
            rows={(memberships.data ?? []).map((row) => ({
              key: row.project_id,
              href: `/projects/${row.project_id}`,
              cells: [
                names.get(row.project_id) ?? "Project",
                row.assignment,
                row.can_view_wages ? "Yes" : "No",
                row.can_view_costs ? "Yes" : "No",
                <RemoveProjectButton key={row.project_id} userId={person.id} projectId={row.project_id} projectName={names.get(row.project_id) ?? "this project"} />,
              ],
            }))}
          />
        </div>
        <div className="mt-4">
          <AssignEveryProjectButton userId={person.id} />
        </div>
        <MemberProjectForm userId={person.id} projects={projects.data ?? []} />
        {self ? null : (
          <div className="mt-6 border-t border-[#f0ece6] pt-4">
            <DeleteMemberButton userId={person.id} name={person.full_name} />
          </div>
        )}
      </article>
    </section>
  );
}
