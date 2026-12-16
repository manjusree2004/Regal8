import Link from "@/components/intent-link";
import { notFound } from "next/navigation";
import { createSnag } from "@/app/actions/snags";
import { FileField } from "@/components/file-field";
import { Field, RecordForm } from "@/components/record-form";
import { loadStudioList } from "@/lib/studio-options";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";
import { studioToday } from "@/lib/today";

export const dynamic = "force-dynamic";

export default async function NewSnagPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await loadStudioSession();
  if (!session.signedIn) return <p className="text-sm text-[#6f6b64]">Sign in to open a snag.</p>;
  if (session.role !== "admin" && session.role !== "supervisor") {
    return <p className="text-sm text-[#6f6b64]">Your account cannot open a snag.</p>;
  }
  const supabase = await createClient();
  const project = await supabase!.from("projects").select("id, name").eq("id", id).maybeSingle();
  if (!project.data) notFound();
  const [members, profiles, categories] = await Promise.all([
    supabase!.from("project_members").select("user_id, assignment").eq("project_id", id),
    supabase!.from("profiles").select("id, full_name, role").eq("active", true).order("full_name"),
    loadStudioList("snag_category"),
  ]);
  const memberIds = new Set((members.data ?? []).map((row) => row.user_id));
  const people = (profiles.data ?? []).filter((person) => person.role !== "client_rep" && (person.role === "admin" || memberIds.has(person.id)));
  const today = studioToday();

  return (
    <div>
      <Link href={`/projects/${id}?tab=snags`} className="text-sm text-[#6f6b64] underline-offset-4 hover:underline">{project.data.name}</Link>
      <div className="mt-4">
        <RecordForm title="New snag" description="This stays on the project. It does not reopen a completed project, and it creates one linked task when someone is assigned." action={createSnag}>
          <input type="hidden" name="projectId" value={id} />
          <Field label="Snag title" name="title" required />
          <Field label="Description" name="description" />
          <Field label="Location or area" name="location" />
          <label className="block text-sm text-[#6f6b64]">
            Category
            <select name="category" className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3">
              <option value="">No category</option>
              {categories.names.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
          </label>
          <label className="block text-sm text-[#6f6b64]">
            Priority
            <select name="priority" defaultValue="medium" className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3">
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </label>
          <Field label="Date reported" name="reportedOn" type="date" defaultValue={today} />
          <label className="block text-sm text-[#6f6b64]">
            Assign to
            <select name="assigneeId" className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3">
              <option value="">Unassigned</option>
              {people.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
            </select>
          </label>
          <Field label="Target completion" name="targetDate" type="date" />
          <Field label="Remarks" name="remarks" />
          <FileField name="files" accept="image/jpeg,image/png,image/webp,application/pdf" multiple label="Upload reference photos or documents" />
        </RecordForm>
      </div>
    </div>
  );
}
