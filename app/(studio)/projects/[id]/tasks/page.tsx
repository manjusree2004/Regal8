import Link from "@/components/intent-link";
import { notFound } from "next/navigation";
import { StatusPill } from "@/components/status-mark";
import { createClient } from "@/lib/supabase/server";
import { displayDate } from "@/lib/format";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

export default async function ProjectTasksPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await loadStudioSession();
  if (!session.signedIn) return <p className="text-sm text-[#6f6b64]">Sign in to open this project.</p>;
  const supabase = await createClient();
  const [project, taskResult] = await Promise.all([
    supabase!.from("projects").select("id, name, code").eq("id", id).maybeSingle(),
    supabase!.from("tasks").select("id, title, status, deadline, assignee_id").eq("project_id", id).order("deadline", { ascending: true, nullsFirst: false }),
  ]);
  if (project.error) return <p className="text-sm text-[#8a4032]">{project.error.message}</p>;
  if (!project.data) notFound();
  const tasks = taskResult.data ?? [];
  const assigneeIds = [...new Set(tasks.map((task) => task.assignee_id).filter((value): value is string => Boolean(value)))];
  const people = assigneeIds.length
    ? await supabase!.from("profiles").select("id, full_name").in("id", assigneeIds)
    : { data: [] as { id: string; full_name: string | null }[] };
  const names = new Map((people.data ?? []).map((person) => [person.id, person.full_name?.trim() || "Member"]));
  const canManage = session.role === "admin" || session.role === "supervisor";
  const label = project.data.code ? `${project.data.code} · ${project.data.name}` : project.data.name;

  return (
    <section className="space-y-4">
      <p className="text-sm text-[#6f6b64]">
        <Link href={`/projects/${id}?tab=tasks`} className="hover:underline">{label}</Link>
        <span> / Task</span>
      </p>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Task</h1>
          <p className="mt-1 text-sm text-[#6f6b64]">Tasks saved on this project. Open one for its details.</p>
        </div>
        {canManage ? (
          <Link href={`/tasks/new?project=${id}`} className="inline-flex h-11 items-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white">
            + New task
          </Link>
        ) : null}
      </div>
      {taskResult.error ? <p className="text-sm text-[#8a4032]">{taskResult.error.message}</p> : null}
      <div className="overflow-hidden rounded-2xl border border-[#e6e1d8] bg-white">
        {tasks.length === 0 ? <p className="px-4 py-8 text-sm text-[#6f6b64]">No tasks are saved on this project.</p> : tasks.map((task) => (
          <Link key={task.id} href={`/tasks/${task.id}`} className="flex items-center gap-3 border-b border-[#f0ece6] px-4 py-3 last:border-b-0 hover:bg-[#fbf9f6]">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{task.title}</span>
              <span className="mt-1 block text-xs text-[#6f6b64]">
                {task.assignee_id ? names.get(task.assignee_id) || "Assigned member" : "Unassigned"}
                {task.deadline ? ` · Due ${displayDate(task.deadline)}` : ""}
              </span>
            </span>
            <StatusPill status={task.status} />
            <span aria-hidden="true" className="text-[#c4a574]">›</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
