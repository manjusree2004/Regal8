import { createTask } from "@/app/actions/records";
import { Field, RecordForm } from "@/components/record-form";
import { TaskFields, type TaskPerson } from "@/components/task-fields";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

export default async function NewTaskPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const { project } = await searchParams;
  const session = await loadStudioSession();
  const supabase = session.signedIn ? await createClient() : null;
  const [projects, members, profiles] = supabase
    ? await Promise.all([
        supabase.from("projects").select("id, name, code").order("name"),
        supabase.from("project_members").select("project_id, user_id"),
        supabase.from("profiles").select("id, full_name").eq("active", true).order("full_name"),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }];

  const projectsByPerson = new Map<string, string[]>();
  for (const row of members.data ?? []) {
    const list = projectsByPerson.get(row.user_id) ?? [];
    list.push(row.project_id);
    projectsByPerson.set(row.user_id, list);
  }
  const people: TaskPerson[] = (profiles.data ?? []).map((person) => ({
    id: person.id,
    name: person.full_name?.trim() || "Member",
    projectIds: projectsByPerson.get(person.id) ?? [],
  }));

  return (
    <RecordForm
      title="Create task"
      description="Choose the project, the person who will do the work, and the deadline. The assignment is saved against that person's account."
      action={createTask}
    >
      <TaskFields projects={projects.data ?? []} people={people} projectId={project ?? ""} />
      <Field label="Task name" name="title" required />
      <label className="block text-sm text-[#6f6b64]">
        Priority
        <select name="priority" className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3" defaultValue="medium">
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
      </label>
    </RecordForm>
  );
}
