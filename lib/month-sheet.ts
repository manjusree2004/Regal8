// Adds up one month of attendance per worker. Pure sums only: no database, so it can be checked
// on its own (scripts/check-month-sheet.mts).
// A saved line can stand for several people ("headcount"), and its wage already covers all of
// them, so days and hours count every person too. For one worker that is simply days worked.

export type MonthLine = {
  worker_id: string;
  project_id: string;
  work_date: string;
  status: string;
  remarks: string | null;
  time_in: string | null;
  time_out: string | null;
  regular_hours: number | string | null;
  overtime_hours: number | string | null;
  final_wage: number | string | null;
  headcount: number | string | null;
};

export type MonthTotals = { days: number; absent: number; leave: number; hours: number; overtime: number; wage: number | null; open: number };

const round = (value: number) => Math.round(value * 100) / 100;
const number = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : 0);

export function peopleOf(line: Pick<MonthLine, "headcount">) {
  return Math.max(1, number(line.headcount));
}

export function lineHours(line: MonthLine) {
  return round((number(line.regular_hours) + number(line.overtime_hours)) * peopleOf(line));
}

export function lineOvertime(line: MonthLine) {
  return round(number(line.overtime_hours) * peopleOf(line));
}

// In, but never out: the hours are unknown, so the line is counted as a day and pointed out.
export function isOpen(line: MonthLine) {
  return (line.status === "present" || line.status === "half_day") && !line.time_out;
}

// The database leaves a wage empty when this account may not see it. A total with some lines
// hidden would be wrong, so it stays hidden as a whole.
export function monthTotals(lines: MonthLine[]): MonthTotals {
  const worked = new Map<string, { sum: number; most: number }>();
  const totals: MonthTotals = { days: 0, absent: 0, leave: 0, hours: 0, overtime: 0, wage: 0, open: 0 };
  for (const line of lines) {
    const people = peopleOf(line);
    if (line.status === "present" || line.status === "half_day") {
      const key = `${line.worker_id} ${line.work_date}`;
      const day = worked.get(key) ?? { sum: 0, most: 0 };
      day.sum += line.status === "half_day" ? people / 2 : people;
      day.most = Math.max(day.most, people);
      worked.set(key, day);
    } else if (line.status === "absent") totals.absent += people;
    else totals.leave += people;
    totals.hours += lineHours(line);
    totals.overtime += lineOvertime(line);
    if (isOpen(line)) totals.open += 1;
    if (line.final_wage === null) totals.wage = null;
    else if (totals.wage !== null) totals.wage += number(line.final_wage);
  }
  // Two projects on one day is still one day.
  for (const day of worked.values()) totals.days += Math.min(day.sum, day.most);
  return { ...totals, days: round(totals.days), hours: round(totals.hours), overtime: round(totals.overtime), wage: totals.wage === null ? null : round(totals.wage) };
}

export function byWorker(lines: MonthLine[]) {
  const groups = new Map<string, MonthLine[]>();
  for (const line of lines) groups.set(line.worker_id, [...(groups.get(line.worker_id) ?? []), line]);
  return groups;
}

export function readMonth(value: string | undefined, today: string) {
  return value && /^20\d{2}-(0[1-9]|1[0-2])$/.test(value) ? value : today.slice(0, 7);
}

export function shiftMonth(month: string, by: number) {
  const at = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + by;
  return `${Math.floor(at / 12)}-${String((at % 12) + 1).padStart(2, "0")}`;
}
