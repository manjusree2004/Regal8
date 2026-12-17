import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { isOpen, lineHours, lineOvertime, peopleOf } from "@/lib/month-sheet";
import type { MonthSheet, WorkerMonth } from "@/lib/month-sheet-data";
import { displayDate } from "@/lib/format";
import { attendanceLabel } from "@/lib/worker-rules";

const styles = StyleSheet.create({
  page: { padding: 32, paddingBottom: 44, fontFamily: "Helvetica", fontSize: 9, color: "#1c1c1a" },
  kicker: { fontSize: 8, letterSpacing: 2, color: "#8a857c", marginBottom: 4 },
  title: { fontFamily: "Helvetica-Bold", fontSize: 18, marginBottom: 2 },
  sub: { color: "#6f6b64", marginBottom: 12 },
  head: { flexDirection: "row", backgroundColor: "#1c1c1a", color: "#ffffff", paddingVertical: 5, paddingHorizontal: 6 },
  row: { flexDirection: "row", borderBottomWidth: 0.4, borderBottomColor: "#e6e1d8", paddingVertical: 4, paddingHorizontal: 6 },
  total: { flexDirection: "row", backgroundColor: "#f3efe8", fontFamily: "Helvetica-Bold", paddingVertical: 6, paddingHorizontal: 6 },
  note: { marginTop: 8, color: "#6f6b64" },
  signs: { flexDirection: "row", gap: 40, marginTop: 44 },
  sign: { flex: 1, borderTopWidth: 0.7, borderTopColor: "#1c1c1a", paddingTop: 4, color: "#6f6b64" },
  foot: { position: "absolute", bottom: 20, left: 32, right: 32, fontSize: 8, color: "#8a857c", textAlign: "right" },
});

type Column = { label: string; width: number; right?: boolean };

function Cells({ columns, values }: { columns: Column[]; values: string[] }) {
  return columns.map((column, at) => <Text key={column.label} style={{ flex: column.width, paddingRight: 4, textAlign: column.right ? "right" : "left" }}>{values[at]}</Text>);
}

export function MonthSheetDocument({ data }: { data: MonthSheet }) {
  return (
    <Document>
      {data.worker ? <WorkerPage data={data} worker={data.worker} /> : (
        <>
          <SummaryPage data={data} />
          {data.workers.map((worker) => <WorkerPage key={worker.id} data={data} worker={worker} />)}
        </>
      )}
    </Document>
  );
}

function Footer({ data }: { data: MonthSheet }) {
  return <Text fixed style={styles.foot} render={({ pageNumber, totalPages }) => `REGAL 8 · ${data.label} · page ${pageNumber} of ${totalPages}`} />;
}

function SummaryPage({ data }: { data: MonthSheet }) {
  const columns: Column[] = [
    { label: "Worker", width: 3 }, { label: "Worker ID", width: 1.7 }, { label: "Trade", width: 1.7 }, { label: "Days", width: 0.9, right: true },
    { label: "Absent", width: 0.9, right: true }, { label: "Leave", width: 0.9, right: true }, { label: "Hours", width: 1, right: true }, { label: "Overtime", width: 1.2, right: true },
    ...(data.showWages ? [{ label: `Wage ${data.currency}`, width: 1.6, right: true }] : []),
  ];
  return (
    <Page size="A4" style={styles.page}>
      <Text style={styles.kicker}>REGAL 8</Text>
      <Text style={styles.title}>Worker sheet</Text>
      <Text style={styles.sub}>{data.label}{data.projectName ? ` · ${data.projectName}` : " · All projects"}</Text>
      <View fixed style={styles.head}><Cells columns={columns} values={columns.map((column) => column.label)} /></View>
      {data.workers.map((worker) => (
        <View key={worker.id} wrap={false} style={styles.row}>
          <Cells columns={columns} values={[worker.name, worker.code, worker.trade, ...totalCells(worker), wageText(worker)]} />
        </View>
      ))}
      <Footer data={data} />
    </Page>
  );
}

// Days worked but no money means no wage rate is saved yet, not that the pay is zero.
function wageText({ totals }: WorkerMonth) {
  if (totals.wage === null) return "Hidden";
  return totals.wage === 0 && totals.days > 0 ? "No rate" : totals.wage.toFixed(2);
}

function totalCells(worker: WorkerMonth) {
  const { days, absent, leave, hours, overtime } = worker.totals;
  return [days, absent, leave, hours, overtime].map(String);
}

function WorkerPage({ data, worker }: { data: MonthSheet; worker: WorkerMonth }) {
  const wages = worker.totals.wage !== null;
  const several = worker.lines.some((line) => peopleOf(line) > 1);
  const columns: Column[] = [
    { label: "Date", width: 1.6 }, { label: "Project", width: 2.2 }, { label: "Status", width: 1.3 }, ...(several ? [{ label: "People", width: 0.9, right: true }] : []),
    { label: "In", width: 0.9, right: true }, { label: "Out", width: 0.9, right: true }, { label: "Hours", width: 1, right: true }, { label: "Overtime", width: 1.1, right: true },
    ...(wages ? [{ label: `Wage ${data.currency}`, width: 1.5, right: true }] : []),
  ];
  return (
    <Page size="A4" style={styles.page}>
      <Text style={styles.kicker}>REGAL 8</Text>
      <Text style={styles.title}>{worker.name}</Text>
      <Text style={styles.sub}>{[worker.code, worker.trade, data.label, data.projectName].filter(Boolean).join(" · ")}</Text>
      <View fixed style={styles.head}><Cells columns={columns} values={columns.map((column) => column.label)} /></View>
      {worker.lines.map((line, at) => (
        <View key={at} wrap={false} style={styles.row}>
          <Cells columns={columns} values={[
            displayDate(line.work_date), line.project, attendanceLabel(line.status), ...(several ? [String(peopleOf(line))] : []),
            line.time_in?.slice(0, 5) ?? "", line.time_out?.slice(0, 5) ?? (isOpen(line) ? "Not saved" : ""), String(lineHours(line)), String(lineOvertime(line)),
            Number(line.final_wage ?? 0).toFixed(2),
          ]} />
        </View>
      ))}
      <View wrap={false}>
        <View style={styles.total}>
          <Cells columns={columns} values={[`${worker.totals.days} days`, "", "", ...(several ? [""] : []), "", "", String(worker.totals.hours), String(worker.totals.overtime), wageText(worker)]} />
        </View>
        <Text style={styles.note}>Absent {worker.totals.absent} · Leave {worker.totals.leave}. Hours include overtime.{worker.totals.open ? ` ${worker.totals.open} with no check-out: those hours are not counted.` : ""}</Text>
        <View style={styles.signs}><Text style={styles.sign}>Worker signature</Text><Text style={styles.sign}>Approved by</Text></View>
      </View>
      <Footer data={data} />
    </Page>
  );
}
