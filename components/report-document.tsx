import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ReportBundle } from "@/lib/reports";

const styles = StyleSheet.create({
  page: { padding: 32, fontFamily: "Helvetica", fontSize: 9, color: "#1c1c1a" },
  kicker: { fontSize: 8, letterSpacing: 2, color: "#8a857c", marginBottom: 4 },
  title: { fontFamily: "Helvetica-Bold", fontSize: 18, marginBottom: 2 },
  sub: { color: "#6f6b64", marginBottom: 12 },
  heading: { fontFamily: "Helvetica-Bold", fontSize: 12, marginTop: 14, marginBottom: 6 },
  head: { flexDirection: "row", backgroundColor: "#1c1c1a", color: "#ffffff", paddingVertical: 4, paddingHorizontal: 6 },
  row: { flexDirection: "row", borderBottomWidth: 0.4, borderBottomColor: "#e6e1d8", paddingVertical: 4, paddingHorizontal: 6 },
  cell: { flex: 1 },
  barTrack: { flex: 1, height: 7, backgroundColor: "#f3efe8", marginHorizontal: 6 },
  bar: { height: 7, backgroundColor: "#2f7d57" },
});

export function ReportDocument({ data }: { data: ReportBundle }) {
  const day = data.from === data.to;
  const spentMax = Math.max(...data.projectsCost.map((row) => row.labour + row.materials + row.other), 1);
  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <Text style={styles.kicker}>REGAL 8</Text>
        <Text style={styles.title}>{day ? "Daily report" : "Studio report"}</Text>
        <Text style={styles.sub}>{day ? data.from : `${data.from} to ${data.to}`}</Text>

        <Text style={styles.heading}>Project costs</Text>
        {data.projectsCost.map((row) => {
          const spent = row.labour + row.materials + row.other;
          return (
            <View key={row.projectId} style={{ flexDirection: "row", alignItems: "center", marginBottom: 4 }}>
              <Text style={{ width: 110 }}>{row.project}</Text>
              <View style={styles.barTrack}>
                <View style={[styles.bar, { width: `${Math.min(100, (spent / spentMax) * 100)}%` }]} />
              </View>
              <Text style={{ width: 70, textAlign: "right" }}>{data.currency} {spent.toFixed(0)}</Text>
            </View>
          );
        })}

        <Table
          title="Attendance"
          headers={["Date", "Present", "Absent", "Half", "Leave"]}
          rows={data.attendance.map((row) => [row.date, String(row.present), String(row.absent), String(row.halfDay), String(row.sickLeave + row.leave)])}
        />
        <Table
          title="Labour"
          headers={["Date", "Hours", "Wages"]}
          rows={data.hours.map((row) => [row.date, String(row.hours), data.labour.find((item) => item.date === row.date)?.wage.toFixed(2) ?? "—"])}
        />
        <Table
          title="Materials"
          headers={["Project", "Quantity"]}
          rows={data.materials.map((row) => [row.project, String(row.quantity)])}
        />
        <Table
          title="Expenses"
          headers={["Category", "Amount"]}
          rows={data.expenses.map((row) => [row.category, `${data.currency} ${row.total.toFixed(2)}`])}
        />
        <Table
          title="Equipment"
          headers={["Item", "Hours", "Cost"]}
          rows={data.equipment.map((row) => [row.label, String(row.hours), `${data.currency} ${row.cost.toFixed(2)}`])}
        />
        <Table
          title="Tasks"
          headers={["Project", "Completed", "Open"]}
          rows={data.progress.map((row) => [row.project, String(row.done), String(row.open)])}
        />
        <Table
          title="Snags"
          headers={["Status", "Count"]}
          rows={data.snags.map((row) => [row.status, String(row.count)])}
        />
      </Page>
    </Document>
  );
}

function Table({ title, headers, rows }: { title: string; headers: string[]; rows: string[][] }) {
  if (rows.length === 0) return null;
  return (
    <View>
      <Text style={styles.heading}>{title}</Text>
      <View style={styles.head}>
        {headers.map((header) => <Text key={header} style={styles.cell}>{header}</Text>)}
      </View>
      {rows.map((row) => (
        <View key={row.join("|")} style={styles.row}>
          {row.map((cell, index) => <Text key={`${cell}-${index}`} style={styles.cell}>{cell}</Text>)}
        </View>
      ))}
    </View>
  );
}
