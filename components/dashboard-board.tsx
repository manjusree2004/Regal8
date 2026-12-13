import Link from "@/components/intent-link";
import { CountUp } from "@/components/count-up";
import { Greeting } from "@/components/greeting";
import { BoxIcon, CheckIcon, FolderIcon, PeopleIcon } from "@/components/icons";
import { StatusPill } from "@/components/status-mark";
import type { CommandCentre } from "@/lib/command";
import { statusTone } from "@/lib/status-tone";

function conic(parts: { value: number; color: string }[]) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  if (total === 0) return "conic-gradient(#e7e2d8 0deg 360deg)";
  let cursor = 0;
  const stops = parts.map((part) => {
    const start = cursor;
    cursor += (part.value / total) * 360;
    return `${part.color} ${start}deg ${cursor}deg`;
  });
  return `conic-gradient(from 180deg, ${stops.join(", ")})`;
}

export function DashboardBoard({
  data,
  offline,
}: {
  data: CommandCentre;
  offline: boolean;
}) {
  const projectTotal = data.projectsActive + data.projectsPlanning + data.projectsOnHold + data.projectsCompleted;
  const stagePeak = Math.max(1, data.projectsActive, data.projectsPlanning, data.projectsCompleted);
  const dash = offline ? "—" : null;

  const shortcuts = [
    data.session.role === "admin" ? { href: "/projects/new", label: "New project", Icon: FolderIcon } : null,
    data.session.role === "admin" ? { href: "/people/new", label: "Add member", Icon: PeopleIcon } : null,
    data.canViewMaterials && data.session.role !== "client_rep"
      ? { href: "/materials/new", label: "Add material", Icon: BoxIcon }
      : null,
    data.session.role === "admin" || data.session.role === "supervisor"
      ? { href: "/tasks/new", label: "New task", Icon: CheckIcon }
      : null,
  ].filter((item): item is { href: string; label: string; Icon: typeof FolderIcon } => item !== null).slice(0, 3);

  return (
    <div className="space-y-3 lg:-mt-14">
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <Greeting />
          <h1 className="brand-title text-[34px] font-semibold leading-none tracking-[-0.04em] sm:text-[42px]">REGAL 8</h1>
          <span className="mt-2 block h-0.5 w-10 rounded-full bg-[#c4a574]" />
          <p className="mt-2 text-xs text-[#8a857c] sm:text-sm">Architecture · Planning · Execution</p>
        </div>
        <div className="hidden h-[132px] w-[min(46%,280px)] overflow-hidden rounded-[20px] sm:block lg:mt-14">
          {/* Small copy (24 KB, was 356 KB): this box is hidden on phones, and lazy keeps a hidden image from downloading. */}
          <picture className="block h-full w-full">
            <source srcSet="/hero-studio-560.webp" type="image/webp" />
            <img src="/hero-studio-560.jpg" alt="" width={560} height={264} loading="lazy" decoding="async" className="h-full w-full object-cover object-center" />
          </picture>
        </div>
      </header>

      <section className="flex flex-wrap gap-2">
        <StatTile href="/projects" tint="bg-[#f7f1e6]" iconTint="bg-[#f3e6cf] text-[#8a6232]" label="Projects" value={dash ?? String(projectTotal)} note="Total projects" Icon={FolderIcon} />
        <StatTile href="/tasks" tint="bg-[#eef6f1]" iconTint="bg-[#dceee4] text-[#2f7d57]" label="Tasks" value={dash ?? String(data.tasksOpen)} note="Open tasks" Icon={CheckIcon} />
        <StatTile href="/people" tint="bg-[#f4efe6]" iconTint="bg-[#ebe3d4] text-[#6d5b3f]" label="People" value={dash ?? String(data.people)} note="Team members" Icon={PeopleIcon} />
        <StatTile
          href="/materials"
          tint="bg-[#f8f1ea]"
          iconTint="bg-[#f3e4d6] text-[#8a6232]"
          label="Materials"
          value={offline || !data.canViewMaterials ? "—" : String(data.materialCategories)}
          note={offline || !data.canViewMaterials ? "Not connected" : data.lowStock > 0 ? `${data.lowStock} low stock` : "Categories"}
          Icon={BoxIcon}
        />
      </section>

      <section className="grid gap-3 lg:grid-cols-2">
        <article className="draw-card rounded-[22px] border border-[#e6e1d8] bg-white p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">Project overview</h2>
            <Link href="/projects" className="text-xs text-[#6f6b64]">All projects →</Link>
          </div>
          <div className="mt-3 flex items-center gap-4">
            <div
              className="chart-enter grid h-[84px] w-[84px] shrink-0 place-items-center rounded-full"
              style={{
                background: conic([
                  { value: data.projectsActive, color: "#c9896e" },
                  { value: data.projectsPlanning, color: "#c4a574" },
                  { value: data.projectsCompleted, color: "#2f7d57" },
                ]),
              }}
            >
              <div className="grid h-14 w-14 place-items-center rounded-full bg-white text-center leading-none">
                <span className="text-lg font-semibold"><CountUp value={dash ?? projectTotal} /></span>
                <span className="mt-0.5 text-[9px] text-[#8a857c]">Projects</span>
              </div>
            </div>
            <ul className="min-w-0 flex-1 space-y-2">
              <StageRow href="/projects?status=active" label="Active" value={data.projectsActive} color="#c9896e" peak={stagePeak} offline={offline} />
              <StageRow href="/projects?status=planning" label="Planning" value={data.projectsPlanning} color="#c4a574" peak={stagePeak} offline={offline} />
              <StageRow href="/projects?status=completed" label="Completed" value={data.projectsCompleted} color="#2f7d57" peak={stagePeak} offline={offline} />
            </ul>
          </div>
          {data.projectsOnHold > 0 ? (
            <p className="mt-2 flex items-center gap-2 text-xs text-[#6f6b64]">
              <StatusPill status="on_hold" />
              <span>{data.projectsOnHold}</span>
            </p>
          ) : null}
          {data.projects.length > 0 ? (
            <ul className="mt-3 divide-y divide-[#f3f0ea] border-t border-[#f3f0ea]">
              {data.projects.slice(0, 3).map((project) => (
                <li key={project.id}>
                  <Link href={`/projects/${project.id}`} className="flex items-center justify-between gap-3 py-1.5 text-xs">
                    <span className="truncate font-medium">{project.name}</span>
                    <StatusPill status={stageStatus[project.stage] ?? "archived"} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </article>

        <article className="draw-card relative overflow-hidden rounded-[22px] border border-[#e6e1d8] bg-white p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">Task status</h2>
            <Link href="/tasks" className="text-xs text-[#6f6b64]">All tasks →</Link>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <TaskMark href="/tasks?status=pending" status="pending" value={offline ? "—" : data.tasksPending} />
            <TaskMark href="/tasks?status=in_progress" status="in_progress" value={offline ? "—" : data.tasksInProgress} />
            <TaskMark href="/tasks?status=delayed" status="delayed" value={offline ? "—" : data.tasksDelayed} />
            <TaskMark href="/tasks?status=completed" status="completed" value={offline ? "—" : data.tasksCompleted} />
          </div>
        </article>
      </section>

      <section className="grid gap-3 lg:grid-cols-3">
        <article className="draw-card rounded-[22px] border border-[#e6e1d8] bg-white p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">Attendance today</h2>
            <Link href="/attendance" className="text-xs text-[#6f6b64]">View sheet →</Link>
          </div>
          <div className="mt-4 grid grid-cols-2 text-center">
            <p><span className="block text-2xl font-semibold text-[#2f7d57]"><CountUp value={offline ? "—" : data.presentToday} /></span><span className="text-[11px] text-[#6f6b64]">On site</span></p>
            <p><span className="block text-2xl font-semibold text-[#1c1c1a]"><CountUp value={offline ? "—" : data.unmarkedToday} /></span><span className="text-[11px] text-[#6f6b64]">Lines</span></p>
          </div>
        </article>

        <article className="draw-card relative overflow-hidden rounded-[22px] border border-[#e6e1d8] bg-white p-4">
          <h2 className="text-sm font-semibold">Studio momentum</h2>
          <p className="mt-3 text-sm font-medium">
            {offline ? "Not connected" : data.progressPercent === null ? "No progress on record" : <><CountUp value={data.progressPercent} />% complete</>}
          </p>
          <p className="mt-1 text-xs leading-5 text-[#6f6b64]">
            {data.message ?? "Progress appears when tasks are saved."}
          </p>
          {data.notices[0] ? (
            <Link href={data.notices[0].href} className="mt-2 block truncate text-xs text-[#8a6232] underline-offset-4 hover:underline">
              {data.notices[0].title}
            </Link>
          ) : null}
          <svg viewBox="0 0 160 48" className="pointer-events-none absolute bottom-0 right-0 h-12 w-36 text-[#e7dcc8]" aria-hidden="true">
            <path d="M0 36 C 30 36, 40 8, 70 16 S 120 40, 160 12 V48 H0 Z" fill="currentColor" />
          </svg>
        </article>

        <article className="draw-card rounded-[22px] border border-[#e6e1d8] bg-white p-4">
          <h2 className="text-sm font-semibold">Quick actions</h2>
          {shortcuts.length === 0 ? (
            <p className="mt-3 text-xs text-[#8a857c]">{data.session.signedIn ? "This account has no create actions." : "Sign in before creating records."}</p>
          ) : (
            <div className={`mt-3 grid gap-2 ${shortcuts.length === 1 ? "grid-cols-1" : "grid-cols-3"}`}>
              {shortcuts.map((item) => (
                <Link key={item.href} href={item.href} className="flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-[#2a2926] px-2 py-3 text-center text-[11px] text-white">
                  <item.Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              ))}
            </div>
          )}
        </article>
      </section>
    </div>
  );
}

function StatTile({
  href,
  tint,
  iconTint,
  label,
  value,
  note,
  Icon,
}: {
  href: string;
  tint: string;
  iconTint: string;
  label: string;
  value: string;
  note: string;
  Icon: typeof FolderIcon;
}) {
  return (
    <Link href={href} className={`inline-flex w-[164px] items-center gap-2 rounded-2xl px-2.5 py-2 ${tint}`}>
      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${iconTint}`}>
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0">
        <span className="block text-lg font-semibold leading-none"><CountUp value={value} /></span>
        <span className="mt-0.5 block truncate text-[11px] text-[#6f6b64]">{label}</span>
        <span className="block truncate text-[10px] text-[#8a857c]">{note}</span>
      </span>
    </Link>
  );
}

function StageRow({
  href,
  label,
  value,
  color,
  peak,
  offline,
}: {
  href: string;
  label: string;
  value: number;
  color: string;
  peak: number;
  offline: boolean;
}) {
  return (
    <li>
      <Link href={href} className="grid grid-cols-[4.6rem_1fr_1.25rem] items-center gap-2">
        <span className="flex items-center gap-1.5 text-xs text-[#6f6b64]">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
          {label}
        </span>
        <span className="h-1 overflow-hidden rounded-full bg-[#f0ece6]">
          <span className="meter-fill block h-full rounded-full" style={{ width: offline || value === 0 ? "0%" : `${(value / peak) * 100}%`, background: color }} />
        </span>
        <span className="text-right text-xs font-semibold">{offline ? "—" : <CountUp value={value} />}</span>
      </Link>
    </li>
  );
}

const stageStatus: Record<string, string> = {
  Planning: "planning",
  Active: "active",
  "On hold": "on_hold",
  Completed: "completed",
  Archived: "archived",
};

function TaskMark({ href, status, value }: { href: string; status: string; value: number | string }) {
  const tone = statusTone(status);
  return (
    <Link href={href} className={`rounded-2xl px-3 py-3 ${tone.soft}`}>
      <span className="flex items-center gap-1.5 text-[11px] font-medium">
        <span className={`h-2 w-2 rounded-full ${tone.dot}`} aria-hidden="true" />
        {tone.label}
      </span>
      <span className="mt-2 block text-2xl font-semibold leading-none"><CountUp value={value} /></span>
    </Link>
  );
}
