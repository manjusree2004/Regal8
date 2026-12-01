import Link from "@/components/intent-link";
import { PrintButton } from "@/components/print-button";
import { money, displayDate } from "@/lib/format";
import { loadReports } from "@/lib/reports";

export const dynamic = "force-dynamic";

export default async function ReportPrintPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; project?: string }>;
}) {
  const data = await loadReports(await searchParams);
  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs tracking-[0.16em] text-[#8a857c]">REGAL 8</p>
          <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Studio report</h1>
          <p className="mt-2 text-sm text-[#6f6b64]">{data.from} to {data.to}. Saved records only.</p>
        </div>
        <PrintButton />
      </div>
      {data.error ? <p className="text-sm text-[#8a4032]">{data.error}</p> : null}
      <Block title="Daily reports" rows={data.daily.map((row) => `${displayDate(row.date)} · ${row.project} · ${row.status}`)} empty="No daily reports in this range." />
      <Block title="Daily read" rows={data.briefing} empty="Nothing in this range is ready to summarise yet." />
      <Block title="Attendance" rows={data.attendance.map((row) => `${displayDate(row.date)}: ${row.present} present, ${row.absent} absent, ${row.halfDay} half day, ${row.sickLeave} sick leave, ${row.leave} leave`)} empty="No attendance in this range." />
      <Block title="Hours on site" rows={data.hours.map((row) => `${displayDate(row.date)}: ${row.hours} hours`)} empty="No hours in this range." />
      <Block title="Labour wages" rows={data.labour.map((row) => `${displayDate(row.date)}: ${money(row.wage, data.currency)}`)} empty={data.wagesHidden ? "Wages are hidden for this account." : "No wage totals in this range."} />
      <Block title="Expenses" rows={data.expenses.map((row) => `${row.category}: ${money(row.total, data.currency)}`)} empty="No expenses in this range." />
      <Block title="Material use" rows={data.materials.map((row) => `${row.project}: ${row.quantity}`)} empty="No material movement in this range." />
      <Block title="Payment requests" rows={data.payments.map((row) => `${row.status}: ${row.count}`)} empty="No payment requests in this range." />
      <Block title="Project costs" rows={data.projectsCost.map((row) => `${row.project}: labour ${money(row.labour, data.currency)}, materials ${money(row.materials, data.currency)}, other ${money(row.other, data.currency)}, received ${money(row.received, data.currency)}`)} empty="No project cost summary is visible." />
      <Block title="Equipment" rows={data.equipment.map((row) => `${row.label}: ${row.hours} hours, ${money(row.cost, data.currency)}`)} empty="No equipment usage in this range." />
      <Block title="Task progress" rows={data.progress.map((row) => `${row.project}: ${row.done} completed, ${row.open} open`)} empty="No tasks are visible." />
      <Block title="Snags" rows={data.snags.map((row) => `${row.status}: ${row.count}`)} empty={data.snagNote ?? "No snags are visible."} />
      <p className="text-sm print:hidden"><Link href="/reports" className="underline-offset-4 hover:underline">Back to reports</Link></p>
    </section>
  );
}

function Block({ title, rows, empty }: { title: string; rows: string[]; empty: string }) {
  return (
    <article>
      <h2 className="text-lg font-semibold">{title}</h2>
      {rows.length === 0 ? <p className="mt-1 text-sm text-[#8a857c]">{empty}</p> : (
        <ul className="mt-2 space-y-1 text-sm text-[#1c1c1a]">
          {rows.map((row, index) => <li key={`${index}-${row}`}>{row}</li>)}
        </ul>
      )}
    </article>
  );
}
