import Link from "next/link";
import { notFound } from "next/navigation";
import { AssignEveryProjectButton, DeleteMemberButton, RemoveProjectButton } from "@/components/member-actions";
import { MemberAccessForm, MemberProjectForm } from "@/components/member-editor";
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

  const [{ data: person }, projects, memberships, auth] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email, role, active").eq("id", id).maybeSingle(),
    supabase.from("projects").select("id, name").order("name"),
    supabase.from("project_members").select("project_id, assignment, can_view_wages, can_view_costs").eq("user_id", id),
    supabase.auth.getUser(),
  ]);
  if (!person) notFound();
  const names = new Map((projects.data ?? []).map((project) => [project.id, project.name]));
  const self = auth.data.user?.id === person.id;

  return (
    <section className="max-w-2xl space-y-4">
      <Link href="/people" className="text-sm text-[#6f6b64] underline-offset-4 hover:underline">All members</Link>
      <h1 className="text-[32px] font-semibold tracking-[-0.03em]">{person.full_name}</h1>
      <p className="text-sm text-[#6f6b64]">{person.email || "No email saved"}</p>
      {notice ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#2f7d57]">Saved.</p> : null}
      <MemberAccessForm userId={person.id} role={person.role} active={person.active} self={self} />

      <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
        <h2 className="text-lg font-semibold">Project access</h2>
        {(memberships.data ?? []).length === 0 ? (
          <p className="mt-3 text-sm text-[#8a857c]">Not assigned to a project yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-[#f0ece6] text-sm">
            {(memberships.data ?? []).map((row) => (
              <li key={row.project_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[#6f6b64]">
                <span>
                  {names.get(row.project_id) ?? "Project"} · {row.assignment}
                  {row.can_view_wages ? " · wages" : ""}
                  {row.can_view_costs ? " · costs" : ""}
                </span>
                <RemoveProjectButton userId={person.id} projectId={row.project_id} projectName={names.get(row.project_id) ?? "this project"} />
              </li>
            ))}
          </ul>
        )}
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
