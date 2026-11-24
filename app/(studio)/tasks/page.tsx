import Link from "next/link";
import { updateTask } from "@/app/actions/records";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

const filters = [
  { id: "all", label: "All" },
  { id: "pending", label: "Pending" },
  { id: "in_progress", label: "In progress" },
  { id: "delayed", label: "Delayed" },
  { id: "completed", label: "Completed" },
] as const;

const statusLabel: Record<string, string> = {
  pending: "Pending",
  in_progress: "In progress",
  delayed: "Delayed",
  completed: "Completed",
};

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
    supabase!.from("tasks").select("id, title, status, priority, deadline, project_id, assignee_id, projects(name)").order("deadline", { ascending: true, nullsFirst: false }),
    supabase!.from("projects").select("id, name, code").order("name"),
    supabase!.from("profiles").select("id, full_name").eq("active", true).order("full_name"),
  ]);
  const { data, error } = taskResult;
  const names = new Map((profileResult.data ?? []).map((person) => [person.id, person.full_name?.trim() || "Member"]));

  const tasks = data ?? [];
  const visible = tasks.filter((task) => {
    if (selected !== "all" && task.status !== selected) return false;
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

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Tasks</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6f6b64]">
            Work across the projects you can open. A task always belongs to one project.
          </p>
        </div>
        {canManage ? (
          <Link href="/tasks/new" className="rounded-full bg-[#2f7d57] px-4 py-2 text-sm text-white">
            New task
          </Link>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2">
        {filters.map((item) => {
          const scoped = tasks.filter((task) => (!project || task.project_id === project) && (!assignee || task.assignee_id === assignee));
          const count = item.id === "all" ? scoped.length : scoped.filter((task) => task.status === item.id).length;
          return (
            <Link
              key={item.id}
              href={queryFor(item.id)}
              className={`rounded-full px-4 py-2 text-sm ${
                selected === item.id ? "bg-[#1c1c1a] text-white" : "border border-[#e6e1d8] bg-white text-[#6f6b64]"
              }`}
            >
              {item.label} ({count})
            </Link>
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
      {visible.length === 0 ? (
        <p className="rounded-[22px] border border-[#e6e1d8] bg-white px-6 py-16 text-center text-sm text-[#8a857c]">
          {tasks.length === 0 ? "No tasks have been created. Add one on a project, or use New task." : "No tasks match this status."}
        </p>
      ) : (
        <ul className="divide-y divide-[#f0ece6] rounded-[22px] border border-[#e6e1d8] bg-white px-5">
          {visible.map((task) => {
            const project = task.projects as { name?: string } | { name?: string }[] | null;
            const projectName = Array.isArray(project) ? project[0]?.name : project?.name;
            return (
              <li key={task.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div>
                  <Link href={`/tasks/${task.id}`} className="font-medium underline-offset-4 hover:underline">{task.title}</Link>
                  <p className="mt-1 text-sm text-[#6f6b64]">
                    <Link href={`/projects/${task.project_id}?tab=tasks`} className="underline-offset-4 hover:underline">{projectName || "Project"}</Link>
                    {" · "}
                    {statusLabel[task.status] ?? task.status}
                    {` · ${task.assignee_id ? names.get(task.assignee_id) || "Assigned member" : "Unassigned"}`}
                    {task.deadline ? ` · Due ${task.deadline}` : ""}
                  </p>
                </div>
                {canManage ? (
                  <form action={updateTask} className="flex items-center gap-2">
                    <input type="hidden" name="taskId" value={task.id} />
                    <select name="status" defaultValue={task.status} className="h-10 rounded-xl border border-[#e6e1d8] bg-white px-2 text-sm">
                      <option value="pending">Pending</option>
                      <option value="in_progress">In progress</option>
                      <option value="delayed">Delayed</option>
                      <option value="completed">Completed</option>
                    </select>
                    <button className="h-10 rounded-full border border-[#e6e1d8] px-3 text-sm">Update</button>
                  </form>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
