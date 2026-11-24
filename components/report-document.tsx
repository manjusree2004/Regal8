import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ReportBundle } from "@/lib/reports";

const styles = StyleSheet.create({
  page: { padding: 36, fontFamily: "Helvetica", fontSize: 10, color: "#1c1c1a" },
  kicker: { fontSize: 8, letterSpacing: 2, color: "#8a857c", marginBottom: 6 },
  title: { fontFamily: "Helvetica-Bold", fontSize: 18, marginBottom: 4 },
  sub: { color: "#6f6b64", marginBottom: 16 },
  heading: { fontFamily: "Helvetica-Bold", fontSize: 12, marginTop: 14, marginBottom: 6 },
  line: { marginBottom: 3 },
  row: { flexDirection: "row", justifyContent: "space-between", borderBottomWidth: 0.4, borderBottomColor: "#e6e1d8", paddingVertical: 4 },
  muted: { color: "#6f6b64" },
});

export function ReportDocument({ data }: { data: ReportBundle }) {
  const day = data.from === data.to;
  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <Text style={styles.kicker}>REGAL 8</Text>
        <Text style={styles.title}>{day ? "Daily report" : "Studio report"}</Text>
        <Text style={styles.sub}>{day ? data.from : `${data.from} to ${data.to}`}</Text>
        {data.briefing.map((line) => <Text key={line} style={styles.line}>{line}</Text>)}

        <Section title="Attendance" rows={data.attendance.map((row) => `${row.date}  ·  ${row.present} present, ${row.absent} absent, ${row.halfDay} half day, ${row.sickLeave} sick leave, ${row.leave} leave`)} />
        <Section title="Hours" rows={data.hours.map((row) => `${row.date}  ·  ${row.hours} hours`)} />
        <Section title="Labour wages" rows={data.labour.map((row) => `${row.date}  ·  ${data.currency} ${row.wage.toFixed(2)}`)} />
        <Section title="Days filed" rows={data.daily.map((row) => `${row.date}  ·  ${row.project}  ·  ${row.status}`)} />
        <Section title="Expenses" rows={data.expenses.map((row) => `${row.category}  ·  ${data.currency} ${row.total.toFixed(2)}`)} />
        <Section title="Materials" rows={data.materials.map((row) => `${row.project}  ·  ${row.quantity}`)} />
        <Section title="Payments" rows={data.payments.map((row) => `${row.status}  ·  ${row.count}`)} />
        <Section title="Project costs" rows={data.projectsCost.map((row) => `${row.project}  ·  labour ${row.labour.toFixed(2)}, materials ${row.materials.toFixed(2)}, other ${row.other.toFixed(2)}, received ${row.received.toFixed(2)}`)} />
        <Section title="Equipment" rows={data.equipment.map((row) => `${row.label}  ·  ${row.hours} h  ·  ${data.currency} ${row.cost.toFixed(2)}`)} />
        <Section title="Tasks" rows={data.progress.map((row) => `${row.project}  ·  ${row.done} completed, ${row.open} open`)} />
        <Section title="Snags" rows={data.snags.map((row) => `${row.status}  ·  ${row.count}`)} />
      </Page>
    </Document>
  );
}

function Section({ title, rows }: { title: string; rows: string[] }) {
  if (rows.length === 0) return null;
  return (
    <View>
      <Text style={styles.heading}>{title}</Text>
      {rows.map((row) => (
        <View key={row} style={styles.row}>
          <Text>{row}</Text>
        </View>
      ))}
    </View>
  );
}
