// Unit checks for lib/month-sheet.ts. Run: node scripts/check-month-sheet.mts
import { byWorker, monthTotals, readMonth, shiftMonth, type MonthLine } from "../lib/month-sheet.ts";

let passed = 0;
function check(name: string, ok: boolean) {
  if (!ok) throw new Error(`FAIL ${name}`);
  passed += 1;
  console.log(`ok ${name}`);
}
const line = (change: Partial<MonthLine> = {}): MonthLine => ({
  worker_id: "a", project_id: "p", work_date: "2026-12-01", status: "present", remarks: null, time_in: "08:00:00", time_out: "18:00:00",
  regular_hours: 8, overtime_hours: 2, final_wage: 157.5, headcount: 1, ...change,
});

let sum = monthTotals([line(), line({ work_date: "2026-12-02", status: "half_day", regular_hours: 4, overtime_hours: 0, final_wage: 60 })]);
check("one full and one half day", sum.days === 1.5 && sum.hours === 14 && sum.overtime === 2 && sum.wage === 217.5);
sum = monthTotals([line({ status: "absent", time_in: null, time_out: null, regular_hours: 0, overtime_hours: 0, final_wage: 0 }), line({ work_date: "2026-12-02", status: "leave", final_wage: 0, regular_hours: 0, overtime_hours: 0 }), line({ work_date: "2026-12-03", status: "sick_leave", final_wage: 0, regular_hours: 0, overtime_hours: 0 })]);
check("absent and leave are not days worked", sum.days === 0 && sum.absent === 1 && sum.leave === 2 && sum.wage === 0);
check("two projects on one day is one day", monthTotals([line(), line({ project_id: "q" })]).days === 1);
check("two half days on one day is one day", monthTotals([line({ status: "half_day" }), line({ project_id: "q", status: "half_day" })]).days === 1);
sum = monthTotals([line({ headcount: 10 })]);
check("a line for ten people counts ten days and their hours, wage once", sum.days === 10 && sum.hours === 100 && sum.overtime === 20 && sum.wage === 157.5);
check("two workers on one day are two days", monthTotals([line(), line({ worker_id: "b" })]).days === 2);
sum = monthTotals([line({ time_out: null, regular_hours: 0, overtime_hours: 0 })]);
check("no check-out is pointed out and adds no hours", sum.open === 1 && sum.hours === 0 && sum.days === 1);
check("one hidden wage hides the whole total", monthTotals([line(), line({ work_date: "2026-12-02", final_wage: null }), line({ work_date: "2026-12-03" })]).wage === null);
check("text numbers from the database add up", monthTotals([line({ final_wage: "0.10" }), line({ work_date: "2026-12-02", final_wage: "0.20" })]).wage === 0.3);
check("lines are grouped by worker", byWorker([line(), line({ worker_id: "b" }), line()]).get("a")?.length === 2);
check("a bad month falls back to this one", readMonth("2026-13", "2026-12-16") === "2026-12" && readMonth("x' or 1", "2026-12-16") === "2026-12" && readMonth("2026-02", "2026-12-16") === "2026-02");
check("months move across the year", shiftMonth("2026-12", 1) === "2027-01" && shiftMonth("2026-01", -1) === "2025-12" && shiftMonth("2026-06", 1) === "2026-07");
console.log(`month sheet checks: ${passed} passed`);
