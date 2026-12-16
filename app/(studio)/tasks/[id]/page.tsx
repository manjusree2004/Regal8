import Link from "@/components/intent-link";
import { assignTask } from "@/app/actions/records";
import { AdminDelete } from "@/components/admin-delete";
import { RecordForm } from "@/components/record-form";
import { StatusPill } from "@/components/status-mark";
import { SpecTable } from "@/components/studio-table";
import { TaskFields, type TaskPerson } from "@/components/task-fields";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";
import { displayDate } from "@/lib/format";
import { isOverdue } from "@/lib/overdue";
import { TaskStatusBadge } from "@/components/task-status-badge";
import { TaskStatusForm } from "@/components/task-status-form";


export const dynamic = "force-dynamic";

export default async function TaskDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await loadStudioSession();
  if (!session.signedIn) {
    return <p className="text-sm text-[#6f6b64]">Sign in to open this task. Access is not assumed.</p>;
  }
  const supabase = await createClient();
  const { data, error } = await supabase!
    .from("tasks")
    .select("id, title, status, priority, deadline, completion_percent, remarks, project_id, assignee_id")
    .eq("id", id)
    .maybeSingle();

  if (error) return <p className="text-sm text-[#8a4032]">{error.message}</p>;
  if (!data) {
    return (
      <section className="max-w-xl">
        <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Task not available</h1>
        <p className="mt-2 text-sm leading-6 text-[#6f6b64]">
          This task is not on your account, or it was removed. Open the task list and choose one that is still there.
        </p>
        <Link href="/tasks" className="mt-4 inline-block text-sm underline-offset-4 hover:underline">All tasks</Link>
      </section>
    );
  }

  const [project, assignee, projects, members, profiles] = await Promise.all([
    supabase!.from("projects").select("name, code").eq("id", data.project_id).maybeSingle(),
    data.assignee_id
      ? supabase!.from("profiles").select("full_name").eq("id", data.assignee_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase!.from("projects").select("id, name, code").order("name"),
    supabase!.from("project_members").select("project_id, user_id"),
    supabase!.from("profiles").select("id, full_name").eq("active", true).order("full_name"),
  ]);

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
  const canManage = session.role === "admin" || session.role === "supervisor";
  const projectLabel = project.data ? `${project.data.code ? `${project.data.code} · ` : ""}${project.data.name}` : "Project";

  return (
    <section className="max-w-3xl space-y-5">
      <div>
        <h1 className="text-[32px] font-semibold tracking-[-0.03em]">{data.title}</h1>
        <div className="mt-4">
          <SpecTable
            rows={[
              { label: "Project", value: projectLabel },
              { label: "Assigned", value: assignee.data?.full_name?.trim() || "Unassigned" },
              { label: "Status", value: <StatusPill status={data.status} /> },
              { label: "Priority", value: data.priority },
              { label: "Due", value: data.deadline ? displayDate(data.deadline) : "Not set" },
              { label: "Complete", value: `${data.completion_percent}%` },
              { label: "Notes", value: data.remarks || "" },
            ]}
          />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
          {canManage || data.assignee_id === session.userId ? <TaskStatusForm taskId={data.id} status={data.status} /> : null}
          <Link href={`/projects/${data.project_id}/tasks`} className="underline-offset-4 hover:underline">Open project</Link>
          <Link href="/tasks" className="underline-offset-4 hover:underline">All tasks</Link>
          {session.role === "admin" ? <AdminDelete id={data.id} kind="task" name={data.title} redirectTo="/tasks" /> : null}
        </div>
      </div>
      {canManage ? (
        <RecordForm title="Assignment" description="Change the project, the person, or the deadline. The person has to belong to that project." action={assignTask}>
          <input type="hidden" name="taskId" value={data.id} />
          <TaskFields
            projects={projects.data ?? []}
            people={people}
            projectId={data.project_id}
            assigneeId={data.assignee_id ?? ""}
            deadline={data.deadline ?? ""}
          />
        </RecordForm>
      ) : null}
    </section>
  );
}
