import { FileButton } from "@/components/file-button";
import Link from "@/components/intent-link";
import { displayDate, money, qty, todayIso } from "@/lib/format";
import { isOpen, lineHours, lineOvertime, peopleOf, shiftMonth, type MonthTotals } from "@/lib/month-sheet";
import { loadMonthSheet, type MonthSheet, type WorkerMonth } from "@/lib/month-sheet-data";
import { attendanceLabel } from "@/lib/worker-rules";

export const dynamic = "force-dynamic";
const pill = "inline-flex h-11 items-center justify-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm";

export default async function WorkerMonthPage({ searchParams }: { searchParams: Promise<{ month?: string; project?: string; worker?: string }> }) {
  const raw = await searchParams;
  const data = await loadMonthSheet(raw);
  const href = (change: { month?: string; project?: string; worker?: string }, path = "/attendance/month") => {
    const next = { month: data.month, project: data.projectId, worker: data.worker?.id ?? "", ...change };
    return `${path}?${new URLSearchParams(Object.entries(next).filter((entry) => entry[1]))}`;
  };
  const worker = data.worker;
  const thisMonth = todayIso().slice(0, 7);

  return (
    <section className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {worker
            ? <Link href={href({ worker: "" })} className="text-sm text-[#6f6b64] underline-offset-4 hover:underline">All workers</Link>
            : <Link href="/attendance" className="text-sm text-[#6f6b64] underline-offset-4 hover:underline">Attendance</Link>}
          <h1 className="mt-1 break-words text-2xl font-semibold tracking-[-0.03em] md:text-[32px]">{worker ? worker.name : "Worker sheet"}</h1>
          <p className="mt-1 text-sm text-[#6f6b64]">{worker ? [worker.code, worker.trade, data.projectName].filter(Boolean).join(" · ") : "Days, hours and wages for the month, added up from attendance."}</p>
        </div>
        {!data.error && data.workers.length > 0 && (worker || !raw.worker) ? (
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <FileButton href={href({}, "/attendance/month/export") + "&type=pdf"} className="inline-flex h-11 items-center justify-center rounded-full bg-[#1c1c1a] px-5 text-sm text-white">PDF</FileButton>
            <FileButton href={href({}, "/attendance/month/export") + "&type=csv"} className={pill}>Excel</FileButton>
          </div>
        ) : null}
      </div>

      {data.error ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">{data.error}</p> : (
        <>
          <div className="flex flex-col gap-2 rounded-[22px] border border-[#e6e1d8] bg-white p-2 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <Link href={href({ month: shiftMonth(data.month, -1) })} aria-label="Previous month" className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-[#e6e1d8] text-lg">‹</Link>
              <p className="min-w-40 flex-1 text-center text-sm font-medium">{data.label}</p>
              {data.month < thisMonth
                ? <Link href={href({ month: shiftMonth(data.month, 1) })} aria-label="Next month" className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-[#e6e1d8] text-lg">›</Link>
                : <span className="h-11 w-11 shrink-0" />}
            </div>
            {!worker ? (
              <form action="/attendance/month" className="flex min-w-0 flex-1 gap-2">
                <input type="hidden" name="month" value={data.month} />
                <label className="min-w-0 flex-1"><span className="sr-only">Project</span>
                  <select key={data.projectId} name="project" defaultValue={data.projectId} className="h-11 w-full min-w-0 rounded-2xl border border-[#e6e1d8] bg-white px-3 text-sm">
                    <option value="">All projects</option>
                    {data.projects.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
                  </select>
                </label>
                <button className="h-11 shrink-0 rounded-full bg-[#1c1c1a] px-5 text-sm text-white">Show</button>
              </form>
            ) : null}
          </div>
          {worker ? <WorkerDays data={data} worker={worker} /> : raw.worker ? (
            <p className="rounded-[22px] border border-[#e6e1d8] bg-white px-5 py-10 text-sm text-[#8a857c]">This worker has no attendance in {data.label}.</p>
          ) : <WorkerList data={data} href={(id) => href({ worker: id })} />}
        </>
      )}
    </section>
  );
}

// Days worked but no money means the worker has no wage rate yet, not that the pay is zero.
function Wage({ totals, currency }: { totals: MonthTotals; currency: string }) {
  if (totals.wage === null) return <span className="text-[#8a857c]">Wage hidden</span>;
  if (totals.wage === 0 && totals.days > 0) return <span className="text-[#7a5a1e]">No wage rate</span>;
  return <>{money(totals.wage, currency)}</>;
}

function WorkerList({ data, href }: { data: MonthSheet; href: (id: string) => string }) {
  if (data.workers.length === 0) return <p className="rounded-[22px] border border-[#e6e1d8] bg-white px-5 py-10 text-sm text-[#8a857c]">No attendance is saved in {data.label}.</p>;
  return (
    <ul className="divide-y divide-[#f0ece6] overflow-hidden rounded-[22px] border border-[#e6e1d8] bg-white text-sm">
      {data.workers.map(({ id, name, code, trade, totals }) => (
        <li key={id}>
          <Link href={href(id)} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-[#fbf9f6] md:grid-cols-[minmax(0,2fr)_6rem_minmax(0,2fr)_9rem_1rem]">
            <span className="min-w-0"><span className="block break-words font-medium">{name}</span><span className="block text-xs text-[#8a857c]">{[code, trade].filter(Boolean).join(" · ")}</span></span>
            <span className="text-right font-medium md:text-left">{qty(totals.days)} {totals.days === 1 ? "day" : "days"}</span>
            <span className="text-[#6f6b64]">
              {qty(totals.hours)} hours{totals.overtime ? `, ${qty(totals.overtime)} overtime` : ""}{totals.absent ? ` · ${totals.absent} absent` : ""}{totals.leave ? ` · ${totals.leave} leave` : ""}
              {totals.open ? <span className="block text-xs text-[#7a5a1e]">{totals.open} with no check-out</span> : null}
            </span>
            <span className="text-right">{data.showWages ? <Wage totals={totals} currency={data.currency} /> : null}</span>
            <span aria-hidden="true" className="hidden text-lg text-[#c4a574] md:block">›</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function WorkerDays({ data, worker }: { data: MonthSheet; worker: WorkerMonth }) {
  const { totals } = worker;
  const facts = [
    ["Days", qty(totals.days)], ["Hours", qty(totals.hours)], ["Overtime", qty(totals.overtime)], ["Absent", qty(totals.absent)], ["Leave", qty(totals.leave)],
    ...(totals.wage === null ? [] : [[`Wage ${data.currency}`, totals.wage.toLocaleString("en-AE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })]]),
  ];
  return (
    <>
      <dl className="grid grid-cols-3 gap-2 lg:grid-cols-6">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-2xl border border-[#e6e1d8] bg-white px-3 py-3"><dt className="text-xs text-[#8a857c]">{label}</dt><dd className="mt-1 break-words text-base font-semibold md:text-lg">{value}</dd></div>
        ))}
      </dl>
      {totals.open ? <p className="rounded-2xl bg-[#fbf4d8] px-4 py-3 text-sm text-[#7a5a1e]">{totals.open} {totals.open === 1 ? "day has" : "days have"} no check-out, so those hours are not counted.</p> : null}
      <ul className="divide-y divide-[#f0ece6] rounded-[22px] border border-[#e6e1d8] bg-white px-4 text-sm">
        {worker.lines.map((line, at) => (
          <li key={at} className="grid grid-cols-2 gap-x-4 gap-y-1 py-3 md:grid-cols-[8rem_minmax(0,1.5fr)_8rem_8rem_minmax(0,1.2fr)_8rem] md:items-center">
            <span className="font-medium">{displayDate(line.work_date)}</span>
            <span className="min-w-0 break-words text-right text-[#6f6b64] md:text-left">{line.project}</span>
            <span>{attendanceLabel(line.status)}{peopleOf(line) > 1 ? ` · ${peopleOf(line)} people` : ""}</span>
            <span className={`text-right md:text-left ${isOpen(line) ? "text-[#7a5a1e]" : "text-[#6f6b64]"}`}>{line.time_in ? `${line.time_in.slice(0, 5)} - ${line.time_out?.slice(0, 5) ?? "open"}` : ""}</span>
            <span className="text-[#6f6b64]">{lineHours(line) ? `${qty(lineHours(line))} hours${lineOvertime(line) ? `, ${qty(lineOvertime(line))} overtime` : ""}` : ""}</span>
            <span className="text-right">{line.final_wage === null ? "" : money(Number(line.final_wage), data.currency)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
