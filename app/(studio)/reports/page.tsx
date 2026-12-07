import nextDynamic from "next/dynamic";
import { SaveFileLink } from "@/components/save-file-link";
import type { ReactNode } from "react";
import { OverviewBars } from "@/components/overview-bars";
import { money, shortDate } from "@/lib/format";
import { loadReports } from "@/lib/reports";

const AttendanceChart = nextDynamic(() => import("@/components/report-charts").then((mod) => mod.AttendanceChart));
const HoursChart = nextDynamic(() => import("@/components/report-charts").then((mod) => mod.HoursChart));
const LabourChart = nextDynamic(() => import("@/components/report-charts").then((mod) => mod.LabourChart));
const MaterialChart = nextDynamic(() => import("@/components/report-charts").then((mod) => mod.MaterialChart));
const ExpenseChart = nextDynamic(() => import("@/components/report-charts").then((mod) => mod.ExpenseChart));

export const dynamic = "force-dynamic";

const views = [
  { id: "summary", label: "Summary", blurb: "The totals, and how far the work has moved." },
  { id: "people", label: "People", blurb: "Attendance, hours, and wages." },
  { id: "materials", label: "Materials", blurb: "Material movement and equipment." },
  { id: "money", label: "Money", blurb: "Budget, money received, spending, and expenses." },
  { id: "site", label: "Site", blurb: "Snags, grouped by status." },
  { id: "files", label: "Files", blurb: "Download this range, or one saved day." },
] as const;

type ReportView = (typeof views)[number]["id"];

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; project?: string; view?: string }>;
}) {
  const filters = await searchParams;
  const data = await loadReports(filters);
  const exportQuery = new URLSearchParams({ from: data.from, to: data.to });
  if (data.projectId) exportQuery.set("project", data.projectId);
  const query = exportQuery.toString();

  const marks = data.attendance.reduce((sum, row) => sum + row.present + row.absent + row.halfDay + row.sickLeave + row.leave, 0);
  const materialQty = data.materials.reduce((sum, row) => sum + row.quantity, 0);
  const { completed, inProgress, pending } = data.taskMix;
  const taskTotal = completed + inProgress + pending;
  const progressPct = taskTotal === 0 ? 0 : Math.round((completed / taskTotal) * 100);
  const budget = data.projectsCost.reduce((sum, row) => sum + (row.budget ?? 0), 0);
  const received = data.projectsCost.reduce((sum, row) => sum + row.received, 0);
  const spent = data.projectsCost.reduce((sum, row) => sum + row.labour + row.materials + row.other, 0);
  const remaining = Math.max(budget - spent, 0);
  const present = data.attendance.reduce((sum, row) => sum + row.present, 0);
  const absent = data.attendance.reduce((sum, row) => sum + row.absent, 0);
  const view: ReportView = views.some((item) => item.id === filters.view) ? filters.view as ReportView : "summary";
  const current = views.find((item) => item.id === view) ?? views[0];
  function viewHref(id: ReportView) {
    const next = new URLSearchParams({ from: data.from, to: data.to, view: id });
    if (data.projectId) next.set("project", data.projectId);
    return `/reports?${next.toString()}`;
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Reports</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6f6b64]">Choose one area. The dates and project stay with you.</p>
          {data.signedIn ? (
            <a
              href={`/reports/print?${query}&back=${encodeURIComponent(viewHref(view))}`}
              className="mt-3 inline-flex h-11 items-center gap-2 rounded-full bg-[#1c1c1a] px-5 text-sm text-white"
            >
              <DownloadIcon /> Export report
            </a>
          ) : null}
        </div>
        <form action="/reports" className="grid w-full grid-cols-1 gap-2 lg:w-auto lg:grid-cols-[auto_auto_auto] lg:items-center">
          <input type="hidden" name="view" value={view} />
          <div className="grid grid-cols-1 gap-1 rounded-[22px] border border-[#e6e1d8] !bg-white px-4 py-1 sm:flex sm:h-11 sm:items-center sm:gap-4 sm:rounded-full sm:py-0">
            <label className="flex h-10 min-w-0 items-center justify-between gap-2 text-xs text-[#8a857c] sm:h-full">
              From
              <input type="date" name="from" defaultValue={data.from} className="h-9 min-w-0 border-0 !bg-transparent text-sm text-[#1c1c1a] !shadow-none" />
            </label>
            <span className="hidden h-5 w-px bg-[#e6e1d8] sm:block" aria-hidden="true" />
            <label className="flex h-10 min-w-0 items-center justify-between gap-2 text-xs text-[#8a857c] sm:h-full">
              To
              <input type="date" name="to" defaultValue={data.to} className="h-9 min-w-0 border-0 !bg-transparent text-sm text-[#1c1c1a] !shadow-none" />
            </label>
          </div>
          <select name="project" defaultValue={data.projectId} className="h-11 w-full rounded-full border border-[#e6e1d8] !bg-white px-4 text-sm lg:w-auto">
            <option value="">All projects</option>
            {data.projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
          </select>
          <button className="h-11 w-full rounded-full bg-[#1c1c1a] px-5 text-sm text-white lg:w-auto">Update</button>
        </form>
      </div>

      {data.error ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">{data.error}</p> : null}

      <nav className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap" aria-label="Report areas">
        {views.map((item) => (
          <a key={item.id} href={viewHref(item.id)} className={`inline-flex h-11 items-center justify-center rounded-full px-3 text-sm ${item.id === view ? "bg-[#1c1c1a] text-white" : "border border-[#e6e1d8] bg-white"}`}>
            {item.label}
          </a>
        ))}
      </nav>
      <p className="text-sm text-[#6f6b64]">{current.blurb}</p>

      {data.signedIn && view === "summary" ? (
        <>
          <div id="overview" className="grid scroll-mt-24 grid-cols-2 gap-3 xl:grid-cols-4">
            <Metric icon={<PeopleIcon />} tint="bg-[#e7f6ee] text-[#2f7d57]" label="People marked" value={marks === 0 ? "0" : String(marks)} />
            <Metric icon={<BoxIcon />} tint="bg-[#e7f6ee] text-[#2f7d57]" label="Material movement" value={String(Math.round(materialQty))} />
            <Metric icon={<WalletIcon />} tint="bg-[#f3ead7] text-[#8a6232]" label="Expenses" value={data.expenseTotal === null ? "—" : money(data.expenseTotal, data.currency)} />
            <Metric icon={<CardIcon />} tint="bg-[#e7f6ee] text-[#2f7d57]" label="Paid requests" value={data.paymentTotal === null ? "—" : money(data.paymentTotal, data.currency)} />
          </div>

          <article id="projects" className="scroll-mt-24 rounded-[22px] border border-[#e6e1d8] bg-white p-5">
            <h2 className="flex items-center gap-2 text-lg font-semibold"><BarsIcon /> Project progress</h2>
            <div className="mt-5 flex flex-col items-center gap-8 sm:flex-row">
              <Ring percent={progressPct} completed={completed} inProgress={inProgress} pending={pending} />
              <ul className="w-full max-w-sm space-y-3 text-sm">
                <Legend swatch="#2f7d57" label="Completed" value={String(completed)} />
                <Legend swatch="#c9896e" label="In progress" value={String(inProgress)} />
                <Legend swatch="#e6cc7a" label="Pending" value={String(pending)} />
              </ul>
            </div>
            {data.progress.length > 0 ? (
              <ul className="mt-6 space-y-3 border-t border-[#f0ece6] pt-4">
                {data.progress.map((row) => {
                  const total = row.done + row.open;
                  const width = total === 0 ? 0 : Math.round((row.done / total) * 100);
                  return (
                    <li key={row.projectId}>
                      <div className="flex justify-between text-sm">
                        <span className="font-medium">{row.project}</span>
                        <span className="text-[#6f6b64]">{width}%</span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#f3efe8]">
                        <div className="h-full rounded-full bg-[#2f7d57]" style={{ width: `${width}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </article>
        </>
      ) : null}

      {data.signedIn && view === "money" ? (
          <article id="finance" className="scroll-mt-24 rounded-[22px] border border-[#e6e1d8] bg-white p-5">
            <h2 className="flex items-center gap-2 text-lg font-semibold"><TrendIcon /> Financial overview</h2>
            <div className="mt-4">
              <OverviewBars budget={budget} received={received} spent={spent} remaining={remaining} />
            </div>
          </article>
      ) : null}

      {data.signedIn && view === "people" ? (
        <>
          <article id="attendance" className="scroll-mt-24 rounded-[22px] border border-[#e6e1d8] bg-white p-5">
            <h2 className="text-lg font-semibold">Attendance</h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Mini label="Present" value={String(present)} />
              <Mini label="Absent" value={String(absent)} />
              <Mini label="Half day" value={String(data.attendance.reduce((sum, row) => sum + row.halfDay, 0))} />
              <Mini label="Leave" value={String(data.attendance.reduce((sum, row) => sum + row.sickLeave + row.leave, 0))} />
            </div>
            <div className="mt-4">{data.attendance.length > 0 ? <AttendanceChart rows={data.attendance} /> : <Empty>No attendance marks in this range.</Empty>}</div>
            {data.attendance.length > 0 ? (
              <Table headers={["Date", "Present", "Absent", "Half day", "Leave"]}>
                {data.attendance.map((row) => (
                  <tr key={row.date} className="border-t border-[#f0ece6]">
                    <td className="py-2 pr-3">{shortDate(row.date)}</td>
                    <td className="py-2 text-right">{row.present}</td>
                    <td className="py-2 text-right">{row.absent}</td>
                    <td className="py-2 text-right">{row.halfDay}</td>
                    <td className="py-2 text-right">{row.sickLeave + row.leave}</td>
                  </tr>
                ))}
              </Table>
            ) : null}
          </article>

          <article id="labour" className="scroll-mt-24 rounded-[22px] border border-[#e6e1d8] bg-white p-5">
            <h2 className="text-lg font-semibold">Labour</h2>
            <div className="mt-4">
              {data.hours.length > 0 ? <HoursChart rows={data.hours} /> : <Empty>No hours were saved in this range.</Empty>}
              {!data.wagesHidden && data.labour.length > 0 ? <div className="mt-4"><LabourChart rows={data.labour} /></div> : null}
            </div>
            {data.hours.length > 0 || data.labour.length > 0 ? (
              <Table headers={["Date", "Hours", "Wages"]}>
                {data.hours.map((row) => (
                  <tr key={row.date} className="border-t border-[#f0ece6]">
                    <td className="py-2 pr-3">{shortDate(row.date)}</td>
                    <td className="py-2 text-right">{row.hours}</td>
                    <td className="py-2 text-right">{data.wagesHidden ? "—" : money(data.labour.find((item) => item.date === row.date)?.wage ?? 0, data.currency)}</td>
                  </tr>
                ))}
              </Table>
            ) : null}
          </article>
        </>
      ) : null}

      {data.signedIn && view === "materials" ? (
        <>
          <article id="materials" className="scroll-mt-24 rounded-[22px] border border-[#e6e1d8] bg-white p-5">
            <h2 className="text-lg font-semibold">Materials</h2>
            <div className="mt-4">{data.materials.length > 0 ? <MaterialChart rows={data.materials} /> : <Empty>No material was issued or returned in this range.</Empty>}</div>
            {data.materials.length > 0 ? (
              <Table headers={["Project", "Quantity"]}>
                {data.materials.map((row) => (
                  <tr key={row.project} className="border-t border-[#f0ece6]">
                    <td className="py-2 pr-3">{row.project}</td>
                    <td className="py-2 text-right">{row.quantity}</td>
                  </tr>
                ))}
              </Table>
            ) : null}
          </article>

          <article id="equipment" className="scroll-mt-24 rounded-[22px] border border-[#e6e1d8] bg-white p-5">
            <h2 className="text-lg font-semibold">Equipment</h2>
            {data.equipment.length === 0 ? <p className="mt-4 text-sm text-[#8a857c]">No equipment hours or hire cost in this range.</p> : (
              <Table headers={["Item", "Hours", "Cost"]}>
                {data.equipment.map((row) => (
                  <tr key={row.label} className="border-t border-[#f0ece6]">
                    <td className="py-2 pr-3">
                      <span className="block">{row.label}</span>
                      <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-[#f3efe8]">
                        <span className="block h-full rounded-full bg-[#3d4f3a]" style={{ width: `${Math.min(100, row.hours)}%` }} />
                      </span>
                    </td>
                    <td className="py-2 text-right">{row.hours}</td>
                    <td className="py-2 text-right">{money(row.cost, data.currency)}</td>
                  </tr>
                ))}
              </Table>
            )}
          </article>
        </>
      ) : null}

      {data.signedIn && view === "money" ? (
          <article id="expenses" className="scroll-mt-24 rounded-[22px] border border-[#e6e1d8] bg-white p-5">
            <h2 className="text-lg font-semibold">Expenses</h2>
            <div className="mt-4">{data.expenses.length > 0 ? <ExpenseChart rows={data.expenses} /> : <Empty>No expenses were saved in this range.</Empty>}</div>
            {data.expenses.length > 0 ? (
              <Table headers={["Category", "Amount"]}>
                {data.expenses.map((row) => (
                  <tr key={row.category} className="border-t border-[#f0ece6]">
                    <td className="py-2 pr-3 capitalize">{row.category.replaceAll("_", " ")}</td>
                    <td className="py-2 text-right">{money(row.total, data.currency)}</td>
                  </tr>
                ))}
              </Table>
            ) : null}
          </article>
      ) : null}

      {data.signedIn && view === "site" ? (
          <article id="snags" className="scroll-mt-24 rounded-[22px] border border-[#e6e1d8] bg-white p-5">
            <h2 className="text-lg font-semibold">Snags</h2>
            <div className="mt-4">
              {data.snags.length === 0 ? <Empty>{data.snagNote ?? "No snags are visible for this filter."}</Empty> : (
                <ul className="space-y-2">
                  {data.snags.map((row) => (
                    <li key={row.status} className="flex items-center justify-between rounded-xl bg-[#f7f4ee] px-3 py-2 text-sm capitalize">
                      <span>{row.status.replaceAll("_", " ")}</span>
                      <span className="font-medium">{row.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </article>
      ) : null}

      {data.signedIn && view === "files" ? (
        <>
          <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
            <h2 className="text-lg font-semibold">This range</h2>
            <p className="mt-1 text-sm text-[#6f6b64]">One file for the dates and project selected above.</p>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <SaveFileLink className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#1c1c1a] px-4 text-sm text-white" href={`/reports/pdf?${query}`}>
                <DownloadIcon /> PDF
              </SaveFileLink>
              <SaveFileLink className="inline-flex h-11 items-center justify-center rounded-full border border-[#e6e1d8] px-4 text-sm" href={`/reports/export?${query}`}>CSV</SaveFileLink>
            </div>
          </article>
          <article id="recent" className="scroll-mt-24 rounded-[22px] border border-[#e6e1d8] bg-white p-5">
            <h2 className="text-lg font-semibold">Recent reports</h2>
            {data.daily.length === 0 ? <p className="mt-4 text-sm text-[#8a857c]">No daily reports were filed in this range.</p> : (
              <ul className="mt-2 divide-y divide-[#f0ece6]">
                {data.daily.map((row) => {
                  const file = new URLSearchParams({ from: row.date, to: row.date, project: row.projectId });
                  return (
                    <li key={row.id} className="flex items-center gap-3 py-3">
                      <span className="rounded-md bg-[#fde8e4] px-2 py-1 text-[10px] font-semibold tracking-wide text-[#8a4032]">PDF</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">Daily report · {row.project}</p>
                        <p className="text-xs capitalize text-[#8a857c]">{shortDate(row.date)} · {row.status.replaceAll("_", " ")}</p>
                      </div>
                      <SaveFileLink compact className="grid h-9 w-9 place-items-center rounded-full border border-[#e6e1d8] text-xs" href={`/reports/pdf?${file.toString()}`} aria-label={`Download PDF for ${row.project} on ${row.date}`}>
                        <DownloadIcon />
                      </SaveFileLink>
                      <SaveFileLink compact className="rounded-full border border-[#e6e1d8] px-3 py-1 text-xs" href={`/reports/export?${file.toString()}`}>CSV</SaveFileLink>
                    </li>
                  );
                })}
              </ul>
            )}
          </article>
        </>
      ) : null}
    </section>
  );
}

function Metric({ icon, tint, label, value }: { icon: ReactNode; tint: string; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 rounded-[22px] border border-[#e6e1d8] bg-white px-4 py-4">
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${tint}`}>{icon}</span>
      <span className="min-w-0">
        <span className="block text-xs text-[#8a857c]">{label}</span>
        <span className="mt-0.5 block truncate text-lg font-semibold tracking-[-0.03em]">{value}</span>
      </span>
    </div>
  );
}

function Table({ headers, children }: { headers: string[]; children: ReactNode }) {
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs tracking-wide text-[#8a857c]">
            {headers.map((header) => <th key={header} className={`py-2 font-medium ${header === headers[0] ? "" : "text-right"}`}>{header}</th>)}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-[#f7f4ee] px-3 py-3">
      <p className="text-xs text-[#8a857c]">{label}</p>
      <p className="mt-1 text-lg font-semibold">{value}</p>
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-[#8a857c]">{children}</p>;
}

function Legend({ swatch, label, value }: { swatch: string; label: string; value: string }) {
  return (
    <li className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: swatch }} />{label}</span>
      <span className="font-medium">{value}</span>
    </li>
  );
}

function Ring({ percent, completed, inProgress, pending }: { percent: number; completed: number; inProgress: number; pending: number }) {
  const total = Math.max(completed + inProgress + pending, 1);
  const a = (completed / total) * 360;
  const b = a + (inProgress / total) * 360;
  const paint = completed + inProgress + pending === 0
    ? "#efeae2"
    : `conic-gradient(#2f7d57 0deg ${a}deg, #c9896e ${a}deg ${b}deg, #e6cc7a ${b}deg 360deg)`;
  return (
    <div className="grid h-44 w-44 shrink-0 place-items-center rounded-full" style={{ background: paint }}>
      <div className="grid h-28 w-28 place-items-center rounded-full bg-white text-center">
        <div>
          <p className="text-3xl font-semibold tracking-[-0.04em]">{percent}%</p>
          <p className="text-[11px] leading-4 text-[#8a857c]">Overall<br />progress</p>
        </div>
      </div>
    </div>
  );
}

function BarsIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M5 19V10M12 19V5M19 19v-7" strokeLinecap="round" />
    </svg>
  );
}

function TrendIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M4 16l5-5 4 4 7-8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M12 4v10m0 0 4-4m-4 4-4-4M5 19h14" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PeopleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0M17 11a3 3 0 1 0-1.5-5.6M16 19a5 5 0 0 0-2-4" strokeLinecap="round" />
    </svg>
  );
}

function BoxIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M3 8l9-4 9 4-9 4-9-4zM3 8v8l9 4 9-4V8M12 12v8" strokeLinejoin="round" />
    </svg>
  );
}

function WalletIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path d="M3 10h18M16 14h2" strokeLinecap="round" />
    </svg>
  );
}

function CardIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 10h18" />
    </svg>
  );
}

