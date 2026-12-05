import Link from "@/components/intent-link";
import { PrintButton } from "@/components/print-button";
import { SaveFileLink } from "@/components/save-file-link";
import { money, displayDate } from "@/lib/format";
import { loadReports } from "@/lib/reports";

export const dynamic = "force-dynamic";

// Report preview. Export (on Finance and Reports) opens this first, inside the app, so the
// report can be read before it is saved. Save PDF and CSV hand the file to the phone's share
// sheet (or download it on a computer); Back returns to the page Export was pressed on.
export default async function ReportPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; project?: string; back?: string }>;
}) {
  const params = await searchParams;
  const data = await loadReports(params);
  const query = new URLSearchParams({ from: data.from, to: data.to });
  if (data.projectId) query.set("project", data.projectId);
  // Only a page on this site, never another address.
  const back = params.back && /^\/(?![/\\])[^\s\\]*$/.test(params.back) ? params.back : `/reports?${query.toString()}`;
  const projectName = data.projects.find((project) => project.id === data.projectId)?.name ?? "All projects";
  const range = data.from === data.to ? displayDate(data.from) : `${displayDate(data.from)} to ${displayDate(data.to)}`;

  const actions = (
    <div className="flex flex-wrap gap-2 print:hidden">
      <Link href={back} className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm">
        ← Back
      </Link>
      <SaveFileLink href={`/reports/pdf?${query.toString()}`} className="inline-flex h-11 items-center rounded-full bg-[#1c1c1a] px-5 text-sm text-white">
        Save PDF
      </SaveFileLink>
      <SaveFileLink href={`/reports/export?${query.toString()}`} className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm">
        CSV
      </SaveFileLink>
      <span className="hidden lg:inline-flex"><PrintButton /></span>
    </div>
  );

  return (
    <section className="space-y-5">
      <div className="space-y-4 rounded-[22px] border border-[#e6e1d8] bg-white p-5">
        <div>
          <p className="text-xs tracking-[0.16em] text-[#8a857c]">REGAL 8 · REPORT PREVIEW</p>
          <h1 className="mt-1 text-[28px] font-semibold tracking-[-0.03em]">Studio report</h1>
          <p className="mt-1 text-sm text-[#6f6b64]">{range} · {projectName} · saved records only</p>
          <p className="mt-2 text-sm text-[#6f6b64] print:hidden">Check it below. If it is right, press Save PDF.</p>
        </div>
        {actions}
      </div>
      {data.error ? <p className="text-sm text-[#8a4032]">{data.error}</p> : null}
      <div className="grid gap-3 lg:grid-cols-2">
        <Block title="Project costs" rows={data.projectsCost.map((row) => `${row.project}: labour ${money(row.labour, data.currency)}, materials ${money(row.materials, data.currency)}, other ${money(row.other, data.currency)}, received ${money(row.received, data.currency)}`)} empty="No project cost summary is visible." />
        <Block title="Expenses" rows={data.expenses.map((row) => `${row.category}: ${money(row.total, data.currency)}`)} empty="No expenses in this range." />
        <Block title="Task progress" rows={data.progress.map((row) => `${row.project}: ${row.done} completed, ${row.open} open`)} empty="No tasks are visible." />
        <Block title="Payment requests" rows={data.payments.map((row) => `${row.status}: ${row.count}`)} empty="No payment requests in this range." />
        <Block title="Attendance" rows={data.attendance.map((row) => `${displayDate(row.date)}: ${row.present} present, ${row.absent} absent, ${row.halfDay} half day, ${row.sickLeave} sick leave, ${row.leave} leave`)} empty="No attendance in this range." />
        <Block title="Hours on site" rows={data.hours.map((row) => `${displayDate(row.date)}: ${row.hours} hours`)} empty="No hours in this range." />
        <Block title="Labour wages" rows={data.labour.map((row) => `${displayDate(row.date)}: ${money(row.wage, data.currency)}`)} empty={data.wagesHidden ? "Wages are hidden for this account." : "No wage totals in this range."} />
        <Block title="Material use" rows={data.materials.map((row) => `${row.project}: ${row.quantity}`)} empty="No material movement in this range." />
        <Block title="Equipment" rows={data.equipment.map((row) => `${row.label}: ${row.hours} hours, ${money(row.cost, data.currency)}`)} empty="No equipment usage in this range." />
        <Block title="Snags" rows={data.snags.map((row) => `${row.status}: ${row.count}`)} empty={data.snagNote ?? "No snags are visible."} />
        <Block title="Daily reports" rows={data.daily.map((row) => `${displayDate(row.date)} · ${row.project} · ${row.status.replaceAll("_", " ")}`)} empty="No daily reports in this range." />
        <Block title="Daily read" rows={data.briefing} empty="Nothing in this range is ready to summarise yet." />
      </div>
      <div className="rounded-[22px] border border-[#e6e1d8] bg-white p-4">{actions}</div>
    </section>
  );
}

function Block({ title, rows, empty }: { title: string; rows: string[]; empty: string }) {
  return (
    <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-4 break-inside-avoid">
      <h2 className="text-base font-semibold">{title}</h2>
      {rows.length === 0 ? <p className="mt-1 text-sm text-[#8a857c]">{empty}</p> : (
        <ul className="mt-2 divide-y divide-[#f0ece6] text-sm text-[#1c1c1a]">
          {rows.map((row, index) => <li key={`${index}-${row}`} className="py-1.5">{row}</li>)}
        </ul>
      )}
    </article>
  );
}
