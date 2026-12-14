import type { ReactNode } from "react";
import Link from "@/components/intent-link";
import { CountUp } from "@/components/count-up";
import { BoxIcon, CheckIcon, FinanceIcon, FolderIcon, PeopleIcon } from "@/components/icons";
import { StatusChip, StatusPill } from "@/components/status-mark";
import { ownerBooksDescription } from "@/lib/finance-books";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";
import { displayDate } from "@/lib/format";
import { fetchAll } from "@/lib/fetch-all";

export const dynamic = "force-dynamic";

const filters = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "planning", label: "Planning" },
  { id: "on_hold", label: "On hold" },
  { id: "completed", label: "Completed" },
] as const;

type ProjectCard = {
  id: string;
  code: string;
  name: string;
  status: string;
  location: string | null;
  expected_completion: string | null;
  client: string;
  progress: number | null;
  tasks: number;
  materials: number;
  finance: number | null;
  people: number;
  cover: string | null;
  building: string | null;
};

function clientName(value: { name?: string } | { name?: string }[] | null) {
  if (Array.isArray(value)) return value[0]?.name || "Client not set";
  return value?.name || "Client not set";
}

function tally(rows: { project_id: string }[] | null) {
  const map = new Map<string, number>();
  for (const row of rows ?? []) map.set(row.project_id, (map.get(row.project_id) ?? 0) + 1);
  return map;
}

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; view?: string; sort?: string }>;
}) {
  const query = await searchParams;
  const selected = filters.some((item) => item.id === query.status) ? query.status! : "all";
  const needle = (query.q ?? "").trim().toLowerCase();
  const view = query.view === "list" ? "list" : "grid";
  const sort = query.sort === "name" ? "name" : "latest";
  const session = await loadStudioSession();

  if (!session.configured) {
    return <Notice title="Projects" body="Supabase is not connected. Projects stay empty until the database can be read. Nothing here is a sample." />;
  }
  if (!session.signedIn) {
    return <Notice title="Projects" body="Sign in to see studio projects. This page does not invent a list." />;
  }

  const supabase = await createClient();
  const [withBuilding, cardCounts] = await Promise.all([
    supabase!
      .from("projects")
      .select("id, code, name, status, location, expected_completion, cover_path, building_config, clients(name)")
      .order("updated_at", { ascending: false }),
    // One database call for every card's counts (migration 0021). Until it is applied, the
    // older way below downloads the rows and counts them here.
    supabase!.rpc("project_card_counts"),
  ]);
  const counted = !cardCounts.error && Array.isArray(cardCounts.data);
  const [tasks, materials, members, expenses, receipts] = counted
    ? [null, null, null, null, null]
    : await Promise.all([
      fetchAll(() => supabase!.from("tasks").select("project_id, status", { count: "exact" }).order("id")),
      fetchAll(() => supabase!.from("material_ledger").select("project_id", { count: "exact" }).eq("kind", "issue").order("id")),
      fetchAll(() => supabase!.from("project_members").select("project_id", { count: "exact" }).order("id")),
      fetchAll(() => supabase!.from("expenses").select("project_id, description", { count: "exact" }).order("id")),
      fetchAll(() => supabase!.from("client_receipts").select("project_id", { count: "exact" }).order("id")),
    ]);
  const projectQuery = withBuilding.error?.message.includes("building_config")
    ? await supabase!
      .from("projects")
      .select("id, code, name, status, location, expected_completion, cover_path, clients(name)")
      .order("updated_at", { ascending: false })
    : withBuilding;
  const { data, error } = projectQuery;

  if (error) return <Notice title="Projects" body={error.message} />;

  const taskStats = new Map<string, { done: number; total: number }>();
  if (!tasks?.error) {
    for (const task of tasks?.data ?? []) {
      const current = taskStats.get(task.project_id) ?? { done: 0, total: 0 };
      current.total += 1;
      if (task.status === "completed") current.done += 1;
      taskStats.set(task.project_id, current);
    }
  }
  const materialCounts = materials?.error ? new Map<string, number>() : tally(materials?.data ?? []);
  const peopleCounts = members?.error ? new Map<string, number>() : tally(members?.data ?? []);
  const financeHidden = Boolean(expenses?.error || receipts?.error);
  const financeCounts = new Map<string, number>();
  if (!financeHidden) {
    for (const [id, count] of tally([...(expenses?.data ?? []).filter((row) => row.description !== ownerBooksDescription), ...(receipts?.data ?? [])])) financeCounts.set(id, count);
  }
  if (counted) {
    for (const row of cardCounts.data as { project_id: string; tasks_total: number; tasks_done: number; material_issues: number; people: number; finance_rows: number }[]) {
      taskStats.set(row.project_id, { done: row.tasks_done, total: row.tasks_total });
      materialCounts.set(row.project_id, row.material_issues);
      peopleCounts.set(row.project_id, row.people);
      financeCounts.set(row.project_id, row.finance_rows);
    }
  }

  const projects: ProjectCard[] = (data ?? []).map((row) => {
    const stats = taskStats.get(row.id);
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      status: row.status,
      location: row.location,
      expected_completion: row.expected_completion,
      client: clientName(row.clients as { name?: string } | { name?: string }[] | null),
      progress: stats && stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : null,
      tasks: stats?.total ?? 0,
      materials: materialCounts.get(row.id) ?? 0,
      finance: financeHidden ? null : financeCounts.get(row.id) ?? 0,
      people: peopleCounts.get(row.id) ?? 0,
      cover: row.cover_path,
      building: "building_config" in row ? (row.building_config as string | null) : null,
    };
  });
  if (sort === "name") projects.sort((a, b) => a.name.localeCompare(b.name));

  const counts = {
    all: projects.length,
    active: projects.filter((item) => item.status === "active").length,
    planning: projects.filter((item) => item.status === "planning").length,
    on_hold: projects.filter((item) => item.status === "on_hold").length,
    completed: projects.filter((item) => item.status === "completed").length,
  };
  const visible = projects.filter((item) => {
    if (selected !== "all" && item.status !== selected) return false;
    if (!needle) return true;
    return [item.name, item.client, item.code, item.location ?? ""].some((part) => part.toLowerCase().includes(needle));
  });

  const path = (next: { status?: string; view?: string; sort?: string }) => {
    const params = new URLSearchParams();
    const status = next.status ?? selected;
    if (status !== "all") params.set("status", status);
    if (needle) params.set("q", query.q ?? "");
    const nextView = next.view ?? view;
    if (nextView === "list") params.set("view", "list");
    const nextSort = next.sort ?? sort;
    if (nextSort === "name") params.set("sort", "name");
    const text = params.toString();
    return text ? `/projects?${text}` : "/projects";
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Projects</h1>
          <p className="mt-1 max-w-xl text-sm text-[#6f6b64]">
            Studio jobs from planning through completion. Open a project for its tasks, materials, finance, and people.
          </p>
        </div>
        {session.role === "admin" ? (
          <Link href="/projects/new" className="inline-flex h-11 items-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white">
            + New project
          </Link>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2">
        <Summary href="/projects" tint="bg-[#f7f1e6]" label="Total projects" value={counts.all} icon={<FolderIcon className="h-4 w-4" />} />
        <Summary href="/projects?status=active" tint="bg-[#f8ebe3]" label="Active" value={counts.active} icon={<span className="h-2.5 w-2.5 rounded-full bg-[#c9896e]" />} />
        <Summary href="/projects?status=planning" tint="bg-[#f8f1ea]" label="Planning" value={counts.planning} icon={<span className="h-2.5 w-2.5 rounded-full bg-[#c4a574]" />} />
        <Summary href="/projects?status=completed" tint="bg-[#e7f6ee]" label="Completed" value={counts.completed} icon={<span className="h-2.5 w-2.5 rounded-full bg-[#2f7d57]" />} />
      </div>

      <form className="flex flex-wrap items-center gap-2" action="/projects">
        {selected !== "all" ? <input type="hidden" name="status" value={selected} /> : null}
        {view === "list" ? <input type="hidden" name="view" value="list" /> : null}
        {sort === "name" ? <input type="hidden" name="sort" value="name" /> : null}
        <input
          name="q"
          defaultValue={query.q ?? ""}
          placeholder="Search projects"
          className="h-10 w-full min-w-0 flex-1 rounded-full border border-[#e6e1d8] bg-white px-4 text-sm sm:w-auto"
        />
      </form>

      <div className="flex flex-wrap items-center gap-2">
        {filters.map((item) => {
          const on = item.id === selected;
          return (
            <StatusChip
              key={item.id}
              href={path({ status: item.id })}
              status={item.id}
              label={item.label}
              count={counts[item.id]}
              active={on}
            />
          );
        })}
        <span className="ml-auto flex items-center gap-1">
          <Link href={path({ view: "grid" })} aria-label="Grid" className={`grid h-8 w-8 place-items-center rounded-lg text-xs ${view === "grid" ? "bg-[#1c1c1a] text-white" : "border border-[#e6e1d8] bg-white"}`}>▦</Link>
          <Link href={path({ view: "list" })} aria-label="List" className={`grid h-8 w-8 place-items-center rounded-lg text-xs ${view === "list" ? "bg-[#1c1c1a] text-white" : "border border-[#e6e1d8] bg-white"}`}>☰</Link>
          <Link href={path({ sort: sort === "name" ? "latest" : "name" })} className="rounded-full border border-[#e6e1d8] bg-white px-3 py-1.5 text-xs text-[#6f6b64]">
            Sort: {sort === "name" ? "Name" : "Latest"}
          </Link>
        </span>
      </div>

      {visible.length === 0 ? (
        <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-8 text-sm text-[#6f6b64]">
          {projects.length === 0 ? "No projects have been created yet." : "No projects match this filter."}
        </p>
      ) : (
        <ul className={view === "list" ? "space-y-2" : "grid gap-3 md:grid-cols-2 xl:grid-cols-3"}>
          {visible.map((project) => (
            <li key={project.id}>
              <Link href={`/projects/${project.id}`} className="block overflow-hidden rounded-[22px] border border-[#e6e1d8] bg-white hover:border-[#d9d3c8]">
                {view === "grid" ? (
                  <div className="relative h-36 bg-[#ece7df]">
                    {project.cover ? <img src={project.cover} alt="" className="h-full w-full object-cover" /> : (
                      <span className="grid h-full place-items-center text-xs text-[#8a857c]">No site image</span>
                    )}
                    <span className="absolute left-3 top-3">
                      <StatusPill status={project.status} />
                    </span>
                  </div>
                ) : null}
                <div className="p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-[11px] tracking-[0.12em] text-[#8a857c]">
                        {project.code && project.code !== project.name ? <span>{project.code}</span> : null}
                        {view === "list" ? <StatusPill status={project.status} /> : null}
                      </p>
                      <h2 className="truncate text-lg font-semibold">{project.name}</h2>
                      {(() => {
                        const detail = [project.client !== project.name ? project.client : "", project.location, project.building].filter(Boolean).join(" · ");
                        return detail ? <p className="truncate text-xs text-[#6f6b64]">{detail}</p> : null;
                      })()}
                    </div>
                    <Ring percent={project.progress} />
                  </div>
                  <div className="mt-3 grid grid-cols-4 gap-1 rounded-xl bg-[#f7f4ee] px-2 py-2 text-center">
                    <Mini label="Tasks" value={String(project.tasks)} icon={<CheckIcon className="mx-auto h-3.5 w-3.5" />} />
                    <Mini label="Materials" value={String(project.materials)} icon={<BoxIcon className="mx-auto h-3.5 w-3.5" />} />
                    <Mini label="Finance" value={project.finance === null ? "—" : String(project.finance)} icon={<FinanceIcon className="mx-auto h-3.5 w-3.5" />} />
                    <Mini label="People" value={String(project.people)} icon={<PeopleIcon className="mx-auto h-3.5 w-3.5" />} />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-[#6f6b64]">
                    <span>{project.expected_completion ? `Due ${displayDate(project.expected_completion)}` : "No due date"}</span>
                    <span aria-hidden="true">→</span>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Summary({ href, tint, label, value, icon }: { href: string; tint: string; label: string; value: number; icon: ReactNode }) {
  return (
    <Link href={href} className={`inline-flex min-w-[140px] flex-1 items-center gap-2 rounded-2xl px-3 py-2 ${tint}`}>
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/80">{icon}</span>
      <span>
        <span className="block text-lg font-semibold leading-none"><CountUp value={value} /></span>
        <span className="text-[11px] text-[#6f6b64]">{label}</span>
      </span>
    </Link>
  );
}

function Mini({ label, value, icon }: { label: string; value: string; icon: ReactNode }) {
  return (
    <span>
      {icon}
      <span className="mt-0.5 block text-sm font-semibold leading-none">{value}</span>
      <span className="text-[10px] text-[#8a857c]">{label}</span>
    </span>
  );
}

function Ring({ percent }: { percent: number | null }) {
  const angle = percent === null ? 0 : percent * 3.6;
  return (
    <span
      className="grid h-14 w-14 shrink-0 place-items-center rounded-full"
      style={{ background: `conic-gradient(#2f7d57 ${angle}deg, #e7e2d8 0deg)` }}
      title="Progress"
      aria-label={percent === null ? "Progress not recorded" : `Progress ${percent}%`}
    >
      <span className="grid h-11 w-11 place-items-center rounded-full !bg-white text-center text-xs font-semibold leading-none">
        {percent === null ? "—" : `${percent}%`}
      </span>
    </span>
  );
}

function Notice({ title, body }: { title: string; body: string }) {
  return (
    <section>
      <h1 className="text-[32px] font-semibold tracking-[-0.03em]">{title}</h1>
      <p className="mt-4 rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#6f6b64]">{body}</p>
    </section>
  );
}
