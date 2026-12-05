import Link from "@/components/intent-link";
import { Greeting } from "@/components/greeting";
import { BoxIcon, CheckIcon, FolderIcon, PeopleIcon } from "@/components/icons";
import type { CommandCentre } from "@/lib/command";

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

  // On a laptop or monitor the dashboard fills the screen height: the two card rows grow
  // (3:2) and their contents sit in the middle, instead of ending two-thirds down the page.
  // 100dvh is in screen pixels; dividing by --zoom (set with the big-screen zoom in
  // globals.css) keeps it to one screen when the app is scaled up.
  return (
    <div className="space-y-3 lg:flex lg:min-h-[calc(100dvh/var(--zoom,1)-8.5rem)] lg:flex-col lg:gap-3 lg:space-y-0">
      <header className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <Greeting />
          <h1 className="text-[34px] font-semibold leading-none tracking-[-0.04em] sm:text-[42px]">REGAL 8</h1>
          <span className="mt-2 block h-0.5 w-10 rounded-full bg-[#c4a574]" />
          <p className="mt-2 text-xs text-[#8a857c] sm:text-sm">Architecture · Planning · Execution</p>
        </div>
        <div className="hidden h-[132px] w-[min(46%,280px)] overflow-hidden rounded-[20px] sm:block">
          <picture>
            {/* Shown at most 280x132 and hidden on phones: a 2x-sized 24 KB WebP (JPEG fallback)
                instead of the 364 KB original, and lazy so phones never download it. */}
            <source srcSet="/hero-studio-560.webp" type="image/webp" />
            <img src="/hero-studio-560.jpg" alt="" width={560} height={264} loading="lazy" decoding="async" className="h-full w-full object-cover object-center" />
          </picture>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <StatTile href="/projects" tint="bg-[#f7f1e6]" iconTint="bg-[#f3e6cf] text-[#8a6232]" label="Projects" value={dash ?? String(projectTotal)} note="Total projects" Icon={FolderIcon} />
        <StatTile href="/tasks" tint="bg-[#eef6f1]" iconTint="bg-[#dceee4] text-[#2f7d57]" label="Tasks" value={dash ?? String(data.tasksOpen)} note="Open tasks" Icon={CheckIcon} />
        <StatTile href="/people" tint="bg-[#f3f0f8]" iconTint="bg-[#e6e1f2] text-[#5c5670]" label="People" value={dash ?? String(data.people)} note="Team members" Icon={PeopleIcon} />
        <StatTile
          href="/materials"
          tint="bg-[#f8f1ea]"
          iconTint="bg-[#f3e4d6] text-[#8a6232]"
          label="Materials"
          value={offline || !data.canViewMaterials ? "—" : String(data.materialItems)}
          note={offline ? "Not connected" : !data.canViewMaterials ? "No access" : data.lowStock > 0 ? `${data.lowStock} low stock` : "Items in stock list"}
          Icon={BoxIcon}
        />
      </section>

      <section className="grid gap-3 md:grid-cols-2 lg:flex-[3]">
        <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-4 lg:flex lg:flex-col">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">Project overview</h2>
            <Link href="/projects" className="text-xs text-[#6f6b64]">All projects →</Link>
          </div>
          <div className="mt-3 flex items-center gap-4 lg:flex-1 lg:gap-8">
            <div
              className="grid h-[84px] w-[84px] shrink-0 place-items-center rounded-full lg:h-[128px] lg:w-[128px]"
              style={{
                background: conic([
                  { value: data.projectsActive, color: "#2f7d57" },
                  { value: data.projectsPlanning, color: "#c4a574" },
                  { value: data.projectsCompleted, color: "#1c1c1a" },
                ]),
              }}
            >
              <div className="grid h-14 w-14 place-items-center rounded-full bg-white text-center leading-none lg:h-[88px] lg:w-[88px]">
                <span className="text-lg font-semibold lg:text-3xl">{dash ?? projectTotal}</span>
                <span className="mt-0.5 text-[9px] text-[#8a857c] lg:text-xs">Projects</span>
              </div>
            </div>
            <ul className="min-w-0 flex-1 space-y-2 lg:space-y-4 lg:text-sm">
              <StageRow href="/projects?status=active" label="Active" value={data.projectsActive} color="#2f7d57" peak={stagePeak} offline={offline} />
              <StageRow href="/projects?status=planning" label="Planning" value={data.projectsPlanning} color="#c4a574" peak={stagePeak} offline={offline} />
              <StageRow href="/projects?status=completed" label="Completed" value={data.projectsCompleted} color="#1c1c1a" peak={stagePeak} offline={offline} />
            </ul>
          </div>
          {data.projectsOnHold > 0 ? <p className="mt-2 text-xs text-[#6f6b64]">{data.projectsOnHold} on hold</p> : null}
          {data.projects.length > 0 ? (
            <ul className="mt-3 divide-y divide-[#f3f0ea] border-t border-[#f3f0ea]">
              {data.projects.slice(0, 3).map((project) => (
                <li key={project.id}>
                  <Link href={`/projects/${project.id}`} className="flex items-center justify-between gap-3 py-1.5 text-xs lg:py-2.5 lg:text-sm">
                    <span className="truncate font-medium">{project.name}</span>
                    <span className="shrink-0 text-[#8a857c]">{project.stage}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </article>

        <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-4 lg:flex lg:flex-col">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">Task status</h2>
            <Link href="/tasks" className="text-xs text-[#6f6b64]">All tasks →</Link>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center lg:flex-1 lg:content-center">
            <TaskMark href="/tasks?status=pending" label="Pending" value={offline ? "—" : data.tasksPending} tone="bg-[#f3e6cf] text-[#8a6232]" mark="play" />
            <TaskMark href="/tasks?status=in_progress" label="In progress" value={offline ? "—" : data.tasksInProgress} tone="bg-[#dceee4] text-[#2f7d57]" mark="go" />
            <TaskMark href="/tasks?status=completed" label="Completed" value={offline ? "—" : data.tasksCompleted} tone="bg-[#ece7f6] text-[#5c5670]" mark="done" />
          </div>
        </article>
      </section>

      <section className="grid gap-3 md:grid-cols-2 lg:flex-[2] lg:grid-cols-3">
        <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-4 lg:flex lg:flex-col">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">Attendance today</h2>
            <Link href="/attendance" className="text-xs text-[#6f6b64]">View sheet →</Link>
          </div>
          <div className="mt-4 grid grid-cols-2 text-center lg:flex-1 lg:content-center">
            <p><span className="block text-2xl font-semibold text-[#2f7d57] lg:text-5xl">{offline ? "—" : data.presentToday}</span><span className="text-[11px] text-[#6f6b64] lg:text-sm">On site</span></p>
            <p><span className="block text-2xl font-semibold text-[#1c1c1a] lg:text-5xl">{offline ? "—" : data.unmarkedToday}</span><span className="text-[11px] text-[#6f6b64] lg:text-sm">Lines</span></p>
          </div>
        </article>

        <article className="relative overflow-hidden rounded-[22px] border border-[#e6e1d8] bg-white p-4 lg:flex lg:flex-col">
          <h2 className="text-sm font-semibold">Studio momentum</h2>
          <p className="mt-3 text-sm font-medium lg:text-2xl">
            {offline ? "Not connected" : data.progressPercent === null ? "No progress on record" : `${data.progressPercent}% complete`}
          </p>
          <p className="mt-1 text-xs leading-5 text-[#6f6b64] lg:text-sm lg:leading-6">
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

        <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-4 lg:flex lg:flex-col">
          <h2 className="text-sm font-semibold">Quick actions</h2>
          {shortcuts.length === 0 ? (
            <p className="mt-3 text-xs text-[#8a857c]">{data.session.signedIn ? "This account has no create actions." : "Sign in before creating records."}</p>
          ) : (
            <div className={`mt-3 grid gap-2 lg:flex-1 lg:content-center ${shortcuts.length === 1 ? "grid-cols-1" : "grid-cols-3"}`}>
              {shortcuts.map((item) => (
                <Link key={item.href} href={item.href} className="flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-[#2a2926] px-2 py-3 text-center text-[11px] text-white lg:gap-2.5 lg:py-6 lg:text-sm">
                  <item.Icon className="h-4 w-4 lg:h-6 lg:w-6" />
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
    <Link href={href} className={`flex min-w-0 items-center gap-2 rounded-2xl px-2.5 py-2 md:px-3.5 md:py-3 ${tint}`}>
      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${iconTint}`}>
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0">
        <span className="block text-lg font-semibold leading-none">{value}</span>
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
      <Link href={href} className="grid grid-cols-[4.6rem_1fr_1.25rem] items-center gap-2 lg:grid-cols-[6.5rem_1fr_1.75rem] lg:gap-3">
        <span className="flex items-center gap-1.5 text-xs text-[#6f6b64] lg:text-sm">
          <span className="h-1.5 w-1.5 rounded-full lg:h-2 lg:w-2" style={{ background: color }} />
          {label}
        </span>
        <span className="h-1 overflow-hidden rounded-full bg-[#f0ece6] lg:h-1.5">
          <span className="block h-full rounded-full" style={{ width: offline || value === 0 ? "0%" : `${(value / peak) * 100}%`, background: color }} />
        </span>
        <span className="text-right text-xs font-semibold lg:text-base">{offline ? "—" : value}</span>
      </Link>
    </li>
  );
}

function TaskMark({ href, label, value, tone, mark }: { href: string; label: string; value: number | string; tone: string; mark: "play" | "go" | "done" }) {
  return (
    <Link href={href} className="rounded-2xl px-1 py-1 hover:bg-[#faf9f6]">
      <span className={`mx-auto grid h-10 w-10 place-items-center rounded-full lg:h-16 lg:w-16 ${tone}`}>
        {mark === "done" ? (
          <svg viewBox="0 0 24 24" className="h-4 w-4 lg:h-6 lg:w-6" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 12 4 4 8-8" /></svg>
        ) : mark === "go" ? (
          <svg viewBox="0 0 24 24" className="h-4 w-4 lg:h-6 lg:w-6" fill="currentColor"><path d="M8 6v12l10-6z" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-4 w-4 lg:h-6 lg:w-6" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 6v6l4 2" /><circle cx="12" cy="12" r="8" /></svg>
        )}
      </span>
      <span className="mt-2 block text-[11px] text-[#6f6b64] lg:mt-3 lg:text-sm">{label}</span>
      <span className="mt-0.5 block text-xl font-semibold leading-none lg:mt-1.5 lg:text-4xl">{value}</span>
    </Link>
  );
}
