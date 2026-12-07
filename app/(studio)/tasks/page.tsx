import Link from "@/components/intent-link";
import { AdminDelete } from "@/components/admin-delete";
import { StatusChip, StatusPill } from "@/components/status-mark";
import { TaskStatusForm } from "@/components/task-status-form";
import { ProjectStacks } from "@/components/project-stacks";
import { DataTable } from "@/components/studio-table";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";
import { displayDate } from "@/lib/format";
import { fetchAll } from "@/lib/fetch-all";
import { countsAsDelayed, isOverdue } from "@/lib/overdue";
import { studioToday } from "@/lib/today";

export const dynamic = "force-dynamic";

const filters = [
  { id: "all", label: "All" },
  { id: "pending", label: "Pending" },
  { id: "in_progress", label: "In progress" },
  { id: "delayed", label: "Delayed" },
  { id: "completed", label: "Completed" },
] as const;

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; project?: string; assignee?: string }>;
}) {
  const { status = "all", project = "", assignee = "" } = await searchParams;
  const selected = filters.some((item) => item.id === status) ? status : "all";
  const session = await loadStudioSession();

  if (!session.configured) {
    return <p className="text-sm text-[#6f6b64]">Supabase is not connected. Tasks stay empty until the database can be read.</p>;
  }
  if (!session.signedIn) {
    return <p className="text-sm text-[#6f6b64]">Sign in to see tasks. This page does not invent a list.</p>;
  }

  const supabase = await createClient();
  const [taskResult, projectResult, profileResult] = await Promise.all([
    fetchAll(() => supabase!.from("tasks").select("id, title, status, priority, deadline, project_id, assignee_id, projects(name)", { count: "exact" }).order("deadline", { ascending: true, nullsFirst: false }).order("id")),
    supabase!.from("projects").select("id, name, code").order("name"),
    supabase!.from("profiles").select("id, full_name").eq("active", true).order("full_name"),
  ]);
  const { data, error } = taskResult;
  const names = new Map((profileResult.data ?? []).map((person) => [person.id, person.full_name?.trim() || "Member"]));

  const tasks = data ?? [];
  const today = studioToday();
  const matchesStatus = (task: { status: string; deadline: string | null }, id: string) =>
    id === "delayed" ? countsAsDelayed(task, today) : task.status === id;
  const visible = tasks.filter((task) => {
    if (selected !== "all" && !matchesStatus(task, selected)) return false;
    if (project && task.project_id !== project) return false;
    if (assignee && task.assignee_id !== assignee) return false;
    return true;
  });
  const queryFor = (nextStatus: string) => {
    const params = new URLSearchParams();
    if (nextStatus !== "all") params.set("status", nextStatus);
    if (project) params.set("project", project);
    if (assignee) params.set("assignee", assignee);
    const text = params.toString();
    return text ? `/tasks?${text}` : "/tasks";
  };
  const canManage = session.role === "admin" || session.role === "supervisor";
  const canDelete = session.role === "admin";

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Tasks</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6f6b64]">
            Projects are listed first. Open a project to see the tasks assigned to it.
          </p>
        </div>
        {canManage ? (
          <Link href="/tasks/new" className="inline-flex h-11 items-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white">
            + New task
          </Link>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2">
        {filters.map((item) => {
          const scoped = tasks.filter((task) => (!project || task.project_id === project) && (!assignee || task.assignee_id === assignee));
          const count = item.id === "all" ? scoped.length : scoped.filter((task) => matchesStatus(task, item.id)).length;
          return (
            <StatusChip
              key={item.id}
              href={queryFor(item.id)}
              status={item.id}
              label={item.label}
              count={count}
              active={selected === item.id}
            />
          );
        })}
      </div>

      <form action="/tasks" className="grid gap-3 rounded-[22px] border border-[#e6e1d8] bg-white p-4 sm:grid-cols-3">
        <input type="hidden" name="status" value={selected === "all" ? "" : selected} />
        <label className="text-sm text-[#6f6b64]">
          Project
          <select name="project" defaultValue={project} className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] px-3">
            <option value="">All projects</option>
            {(projectResult.data ?? []).map((item) => (
              <option key={item.id} value={item.id}>{item.code ? `${item.code} · ` : ""}{item.name}</option>
            ))}
          </select>
        </label>
        <label className="text-sm text-[#6f6b64]">
          Assigned to
          <select name="assignee" defaultValue={assignee} className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] px-3">
            <option value="">Everyone</option>
            {(profileResult.data ?? []).map((person) => (
              <option key={person.id} value={person.id}>{person.full_name?.trim() || "Member"}</option>
            ))}
          </select>
        </label>
        <button className="h-12 self-end rounded-full bg-[#1c1c1a] px-5 text-sm text-white">Filter</button>
      </form>

      {error ? <p className="text-sm text-[#8a4032]">{error.message}</p> : null}
      <ProjectStacks
        initialOpen={project || null}
        empty="No projects yet. Create a project before assigning tasks."
        groups={(projectResult.data ?? [])
          .filter((item) => !project || item.id === project)
          .map((item) => {
            const history = visible.filter((task) => task.project_id === item.id);
            return {
              id: item.id,
              name: item.code ? `${item.code} · ${item.name}` : item.name,
              count: history.length,
              note: `${history.length} ${history.length === 1 ? "task" : "tasks"}`,
              href: `/projects/${item.id}?tab=tasks`,
              panel: (
                <DataTable
                  columns={["Task", "Status", "Assigned", "Due", ...(canManage || history.some((task) => task.assignee_id === session.userId) ? ["Update"] : []), ...(canDelete ? ["Delete"] : [])]}
                  empty={tasks.some((task) => task.project_id === item.id) ? "No tasks match this filter." : "No tasks are assigned to this project yet."}
                  rows={history.map((task) => ({
                    key: task.id,
                    href: `/tasks/${task.id}`,
                    cells: [
                      task.title,
                      <StatusPill key="status" status={task.status} />,
                      task.assignee_id ? names.get(task.assignee_id) || "Assigned member" : "Unassigned",
                      task.deadline ? displayDate(task.deadline) : "—",
                      ...(canManage || history.some((item) => item.assignee_id === session.userId) ? [canManage || task.assignee_id === session.userId ? <TaskStatusForm key="update" taskId={task.id} status={task.status} /> : "—"] : []),
                      ...(canDelete ? [<AdminDelete key="delete" id={task.id} kind="task" name={task.title} />] : []),
                    ],
                  }))}
                />
              ),
            };
          })}
      />
    </section>
  );
}
