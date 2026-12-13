import Link from "@/components/intent-link";
import { AdminDelete } from "@/components/admin-delete";
import { StatusChip, StatusPill } from "@/components/status-mark";
import { TaskStatusForm } from "@/components/task-status-form";
import { ProjectStacks } from "@/components/project-stacks";
import { DataTable } from "@/components/studio-table";
import { ProgressBar, hierarchyMissing } from "@/components/work-ui";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";
import { displayDate } from "@/lib/format";
import { fetchAll } from "@/lib/fetch-all";
import { countsAsDelayed } from "@/lib/overdue";
import { studioToday } from "@/lib/today";

export const dynamic = "force-dynamic";

const filters = [
  { id: "all", label: "All" },
  { id: "pending", label: "Pending" },
  { id: "in_progress", label: "In progress" },
  { id: "delayed", label: "Delayed" },
  { id: "completed", label: "Completed" },
] as const;

type TaskRow = {
  id: string;
  title: string;
  status: string;
  priority: string;
  deadline: string | null;
  project_id: string;
  assignee_id: string | null;
  completion_percent: number | null;
};

type StageRow = {
  id: string;
  project_id: string;
  title: string;
  status: string;
  start_date: string | null;
  due_date: string | null;
};

type ActivityRow = {
  id: string;
  stage_id: string;
  assignee_id: string | null;
  completion_percent: number;
};

function stageIsDelayed(stage: { status: string; due_date: string | null }, today: string) {
  return stage.status === "delayed" || ((stage.status === "pending" || stage.status === "in_progress") && Boolean(stage.due_date) && String(stage.due_date) < today);
}

function inRange(date: string | null, from: string, to: string) {
  if (!from && !to) return true;
  if (!date) return false;
  if (from && date < from) return false;
  if (to && date > to) return false;
  return true;
}

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; project?: string; assignee?: string; from?: string; to?: string }>;
}) {
  const query = await searchParams;
  const status = query.status ?? "all";
  const project = query.project ?? "";
  const assignee = query.assignee ?? "";
  const from = /^\d{4}-\d{2}-\d{2}$/.test(query.from ?? "") ? query.from! : "";
  const to = /^\d{4}-\d{2}-\d{2}$/.test(query.to ?? "") ? query.to! : "";
  const selected = filters.some((item) => item.id === status) ? status : "all";
  const session = await loadStudioSession();

  if (!session.configured) {
    return <p className="text-sm text-[#6f6b64]">Supabase is not connected. Tasks stay empty until the database can be read.</p>;
  }
  if (!session.signedIn) {
    return <p className="text-sm text-[#6f6b64]">Sign in to see tasks. This page does not invent a list.</p>;
  }

  const supabase = await createClient();
  const [taskResult, projectResult, profileResult, stageResult, activityResult] = await Promise.all([
    fetchAll(() => supabase!.from("tasks").select("id, title, status, priority, deadline, project_id, assignee_id, completion_percent", { count: "exact" }).order("deadline", { ascending: true, nullsFirst: false }).order("id")),
    supabase!.from("projects").select("id, name, code, cover_path").order("name"),
    supabase!.from("profiles").select("id, full_name").eq("active", true).order("full_name"),
    supabase!.from("work_stages").select("id, project_id, title, status, start_date, due_date").order("sort_order").order("title"),
    supabase!.from("work_activities").select("id, stage_id, assignee_id, completion_percent"),
  ]);
  const names = new Map((profileResult.data ?? []).map((person) => [person.id, person.full_name?.trim() || "Member"]));
  const tasks = (taskResult.data ?? []) as TaskRow[];
  const today = studioToday();
  const canManage = session.role === "admin" || session.role === "supervisor";
  const hierarchyReady = !stageResult.error && !activityResult.error;
  const hierarchyUnavailable = hierarchyMissing(stageResult.error?.message) || hierarchyMissing(activityResult.error?.message);

  const queryFor = (nextStatus: string) => {
    const params = new URLSearchParams();
    if (nextStatus !== "all") params.set("status", nextStatus);
    if (project) params.set("project", project);
    if (assignee) params.set("assignee", assignee);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    const text = params.toString();
    return text ? `/tasks?${text}` : "/tasks";
  };

  if (!hierarchyReady) {
    return (
      <LegacyTasks
        tasks={tasks}
        error={hierarchyUnavailable ? taskResult.error?.message : stageResult.error?.message || activityResult.error?.message || taskResult.error?.message}
        projects={projectResult.data ?? []}
        people={profileResult.data ?? []}
        names={names}
        selected={selected}
        project={project}
        assignee={assignee}
        from={from}
        to={to}
        today={today}
        canManage={canManage}
        canDelete={session.role === "admin"}
        userId={session.userId}
        queryFor={queryFor}
        note={hierarchyUnavailable ? "Work stages are not in the database yet, so this list still uses the tasks already saved on each project." : null}
      />
    );
  }

  const stages = (stageResult.data ?? []) as StageRow[];
  const activities = (activityResult.data ?? []) as ActivityRow[];
  const activitiesByStage = new Map<string, ActivityRow[]>();
  for (const activity of activities) {
    const list = activitiesByStage.get(activity.stage_id) ?? [];
    list.push(activity);
    activitiesByStage.set(activity.stage_id, list);
  }

  const narrowed = Boolean(selected !== "all" || assignee || from || to);
  const stageMatches = (stage: StageRow) => {
    const delayed = stageIsDelayed(stage, today);
    if (selected === "delayed" && !delayed) return false;
    if (selected !== "all" && selected !== "delayed" && stage.status !== selected) return false;
    if (assignee && !(activitiesByStage.get(stage.id) ?? []).some((activity) => activity.assignee_id === assignee)) return false;
    if ((from || to) && !inRange(stage.start_date, from, to) && !inRange(stage.due_date, from, to)) return false;
    return true;
  };
  const taskMatches = (task: TaskRow) => {
    if (selected === "delayed" ? !countsAsDelayed(task, today) : selected !== "all" && task.status !== selected) return false;
    if (assignee && task.assignee_id !== assignee) return false;
    if ((from || to) && !inRange(task.deadline, from, to)) return false;
    return true;
  };

  const stagePool = stages.filter((stage) => (!project || stage.project_id === project) && (!assignee || (activitiesByStage.get(stage.id) ?? []).some((activity) => activity.assignee_id === assignee)) && (!(from || to) || inRange(stage.start_date, from, to) || inRange(stage.due_date, from, to)));
  const taskPool = tasks.filter((task) => (!project || task.project_id === project) && (!assignee || task.assignee_id === assignee) && (!(from || to) || inRange(task.deadline, from, to)));
  const projects = (projectResult.data ?? []).filter((item) => {
    if (project && item.id !== project) return false;
    if (!narrowed) return true;
    return stages.some((stage) => stage.project_id === item.id && stageMatches(stage)) || tasks.some((task) => task.project_id === item.id && taskMatches(task));
  });

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Tasks</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6f6b64]">
            Open a project to manage its work stages, activities, daily work items, and site updates.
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
          const stageCount = item.id === "all" ? stagePool.length : stagePool.filter((stage) => item.id === "delayed" ? stageIsDelayed(stage, today) : stage.status === item.id).length;
          const taskCount = item.id === "all" ? taskPool.length : taskPool.filter((task) => item.id === "delayed" ? countsAsDelayed(task, today) : task.status === item.id).length;
          const count = stages.length > 0 ? stageCount : taskCount;
          return <StatusChip key={item.id} href={queryFor(item.id)} status={item.id} label={item.label} count={count} active={selected === item.id} />;
        })}
      </div>

      <FilterForm projects={projectResult.data ?? []} people={profileResult.data ?? []} selected={selected} project={project} assignee={assignee} from={from} to={to} />

      {taskResult.error ? <p className="text-sm text-[#8a4032]">{taskResult.error.message}</p> : null}
      {projects.length === 0 ? (
        <p className="rounded-[22px] border border-[#e6e1d8] bg-white px-4 py-8 text-sm text-[#6f6b64]">No projects match this filter.</p>
      ) : (
        <div className="overflow-hidden rounded-[22px] border border-[#e6e1d8] bg-white">
          {projects.map((item) => {
            const ownStages = stages.filter((stage) => stage.project_id === item.id);
            const ownTasks = tasks.filter((task) => task.project_id === item.id);
            const usingStages = ownStages.length > 0;
            const delayed = usingStages ? ownStages.filter((stage) => stageIsDelayed(stage, today)).length : ownTasks.filter((task) => countsAsDelayed(task, today)).length;
            const completed = usingStages ? ownStages.filter((stage) => stage.status === "completed").length : ownTasks.filter((task) => task.status === "completed").length;
            const active = usingStages ? ownStages.filter((stage) => stage.status === "in_progress").length : ownTasks.filter((task) => task.status === "in_progress").length;
            const total = usingStages ? ownStages.length : ownTasks.length;
            const percents = usingStages
              ? ownStages.map((stage) => {
                  const own = activitiesByStage.get(stage.id) ?? [];
                  if (own.length === 0) return stage.status === "completed" ? 100 : 0;
                  return Math.round(own.reduce((sum, row) => sum + row.completion_percent, 0) / own.length);
                })
              : ownTasks.map((task) => task.completion_percent ?? (task.status === "completed" ? 100 : 0));
            const percent = percents.length === 0 ? 0 : Math.round(percents.reduce((sum, value) => sum + value, 0) / percents.length);
            return (
              <Link key={item.id} href={`/projects/${item.id}?tab=tasks`} className="flex items-center gap-4 border-b border-[#f0ece6] px-4 py-4 last:border-b-0 hover:bg-[#fbf9f6]">
                {item.cover_path ? (
                  <img src={item.cover_path} alt="" className="h-14 w-20 shrink-0 rounded-xl object-cover" />
                ) : (
                  <span className="grid h-14 w-20 shrink-0 place-items-center rounded-xl bg-[#f3f0ea] text-xs text-[#8a857c]">Site</span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{item.name}</span>
                  <span className="mt-1 block text-xs text-[#6f6b64]">
                    {item.code ? `${item.code} · ` : ""}
                    {total} {usingStages ? (total === 1 ? "work stage" : "work stages") : (total === 1 ? "task" : "tasks")}
                    {usingStages && ownTasks.length ? ` · ${ownTasks.length} earlier ${ownTasks.length === 1 ? "task" : "tasks"}` : ""}
                    {` · ${completed} completed · ${active} in progress · ${delayed} delayed`}
                  </span>
                  <span className="mt-2 flex max-w-sm items-center gap-2">
                    <span className="w-full"><ProgressBar percent={percent} /></span>
                    <span className="text-xs text-[#6f6b64]">{percent}%</span>
                  </span>
                </span>
                <span aria-hidden="true" className="text-lg text-[#c4a574]">›</span>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

function FilterForm({
  projects,
  people,
  selected,
  project,
  assignee,
  from,
  to,
}: {
  projects: { id: string; name: string; code: string | null }[];
  people: { id: string; full_name: string | null }[];
  selected: string;
  project: string;
  assignee: string;
  from: string;
  to: string;
}) {
  return (
    <form action="/tasks" className="grid gap-3 rounded-[22px] border border-[#e6e1d8] bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
      <input type="hidden" name="status" value={selected === "all" ? "" : selected} />
      <label className="text-sm text-[#6f6b64]">
        Project
        <select name="project" defaultValue={project} className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] px-3">
          <option value="">All projects</option>
          {projects.map((item) => (
            <option key={item.id} value={item.id}>{item.code ? `${item.code} · ` : ""}{item.name}</option>
          ))}
        </select>
      </label>
      <label className="text-sm text-[#6f6b64]">
        Assigned to
        <select name="assignee" defaultValue={assignee} className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] px-3">
          <option value="">Everyone</option>
          {people.map((person) => (
            <option key={person.id} value={person.id}>{person.full_name?.trim() || "Member"}</option>
          ))}
        </select>
      </label>
      <label className="text-sm text-[#6f6b64]">
        From
        <input name="from" type="date" defaultValue={from} className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] px-3" />
      </label>
      <label className="text-sm text-[#6f6b64]">
        To
        <input name="to" type="date" defaultValue={to} className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] px-3" />
      </label>
      <button className="h-12 self-end rounded-full bg-[#1c1c1a] px-5 text-sm text-white">Filter</button>
    </form>
  );
}

function LegacyTasks({
  tasks,
  error,
  projects,
  people,
  names,
  selected,
  project,
  assignee,
  from,
  to,
  today,
  canManage,
  canDelete,
  userId,
  queryFor,
  note,
}: {
  tasks: TaskRow[];
  error?: string;
  projects: { id: string; name: string; code: string | null }[];
  people: { id: string; full_name: string | null }[];
  names: Map<string, string>;
  selected: string;
  project: string;
  assignee: string;
  from: string;
  to: string;
  today: string;
  canManage: boolean;
  canDelete: boolean;
  userId: string | null;
  queryFor: (status: string) => string;
  note: string | null;
}) {
  const matchesStatus = (task: TaskRow, id: string) => (id === "delayed" ? countsAsDelayed(task, today) : task.status === id);
  const visible = tasks.filter((task) => {
    if (selected !== "all" && !matchesStatus(task, selected)) return false;
    if (project && task.project_id !== project) return false;
    if (assignee && task.assignee_id !== assignee) return false;
    if ((from || to) && !inRange(task.deadline, from, to)) return false;
    return true;
  });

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
      {note ? <p className="text-sm text-[#6f6b64]">{note}</p> : null}
      <div className="flex flex-wrap gap-2">
        {filters.map((item) => {
          const scoped = tasks.filter((task) => (!project || task.project_id === project) && (!assignee || task.assignee_id === assignee) && (!(from || to) || inRange(task.deadline, from, to)));
          const count = item.id === "all" ? scoped.length : scoped.filter((task) => matchesStatus(task, item.id)).length;
          return <StatusChip key={item.id} href={queryFor(item.id)} status={item.id} label={item.label} count={count} active={selected === item.id} />;
        })}
      </div>
      <FilterForm projects={projects} people={people} selected={selected} project={project} assignee={assignee} from={from} to={to} />
      {error ? <p className="text-sm text-[#8a4032]">{error}</p> : null}
      <ProjectStacks
        initialOpen={project || null}
        empty="No projects yet. Create a project before assigning tasks."
        groups={projects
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
                  columns={["Task", "Status", "Assigned", "Due", ...(canManage || history.some((task) => task.assignee_id === userId) ? ["Update"] : []), ...(canDelete ? ["Delete"] : [])]}
                  empty={tasks.some((task) => task.project_id === item.id) ? "No tasks match this filter." : "No tasks are assigned to this project yet."}
                  rows={history.map((task) => ({
                    key: task.id,
                    href: `/tasks/${task.id}`,
                    cells: [
                      task.title,
                      <StatusPill key="status" status={task.status} />,
                      task.assignee_id ? names.get(task.assignee_id) || "Assigned member" : "Unassigned",
                      task.deadline ? displayDate(task.deadline) : "—",
                      ...(canManage || history.some((row) => row.assignee_id === userId) ? [canManage || task.assignee_id === userId ? <TaskStatusForm key="update" taskId={task.id} status={task.status} /> : "—"] : []),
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
