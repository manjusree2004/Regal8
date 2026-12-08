"use client";

import { useEffect, useState, type ReactElement } from "react";
import { money } from "@/lib/format";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const ink = "#1c1c1a";
const bronze = "#a68456";
const green = "#2f7d57";
const clay = "#8a4032";
const stone = "#9a9286";
const sage = "#d7c4a3";
const palette = [ink, green, bronze, clay, stone, sage];
const tick = { fontSize: 11, fill: "#6f6b64" };
const margin = { top: 8, right: 12, left: 4, bottom: 0 };

function useChartMotion() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    setOn(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  return on;
}

export function AttendanceChart({ rows }: { rows: { date: string; present: number; absent: number; halfDay: number; sickLeave: number; leave: number }[] }) {
  const motion = useChartMotion();
  return (
    <ChartFrame>
      <BarChart data={rows} margin={margin} barCategoryGap="48%">
        <CartesianGrid stroke="#f3efe8" vertical={false} />
        <XAxis dataKey="date" tick={tick} axisLine={false} tickLine={false} />
        <YAxis allowDecimals={false} width={32} tick={tick} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: "#f7f4ee" }} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="present" name="Present" stackId="day" fill={green} maxBarSize={28} isAnimationActive={motion} animationDuration={700} animationEasing="ease-out" />
        <Bar dataKey="absent" name="Absent" stackId="day" fill={clay} maxBarSize={28} isAnimationActive={motion} animationDuration={700} animationEasing="ease-out" />
        <Bar dataKey="halfDay" name="Half day" stackId="day" fill={bronze} maxBarSize={28} isAnimationActive={motion} animationDuration={700} animationEasing="ease-out" />
        <Bar dataKey="sickLeave" name="Sick leave" stackId="day" fill={stone} maxBarSize={28} isAnimationActive={motion} animationDuration={700} animationEasing="ease-out" />
        <Bar dataKey="leave" name="Leave" stackId="day" fill={ink} maxBarSize={28} radius={[4, 4, 0, 0]} isAnimationActive={motion} animationDuration={700} animationEasing="ease-out" />
      </BarChart>
    </ChartFrame>
  );
}

export function HoursChart({ rows }: { rows: { date: string; hours: number }[] }) {
  const motion = useChartMotion();
  return (
    <ChartFrame>
      <BarChart data={rows} margin={margin} barCategoryGap="58%">
        <CartesianGrid stroke="#f3efe8" vertical={false} />
        <XAxis dataKey="date" tick={tick} axisLine={false} tickLine={false} />
        <YAxis width={36} tick={tick} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: "#f7f4ee" }} />
        <Bar dataKey="hours" name="Hours" fill={ink} maxBarSize={36} radius={[6, 6, 0, 0]} isAnimationActive={motion} animationDuration={700} animationEasing="ease-out" />
      </BarChart>
    </ChartFrame>
  );
}

export function LabourChart({ rows }: { rows: { date: string; wage: number }[] }) {
  const motion = useChartMotion();
  return (
    <ChartFrame>
      <BarChart data={rows} margin={margin} barCategoryGap="58%">
        <CartesianGrid stroke="#f3efe8" vertical={false} />
        <XAxis dataKey="date" tick={tick} axisLine={false} tickLine={false} />
        <YAxis width={48} tick={tick} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: "#f7f4ee" }} />
        <Bar dataKey="wage" name="Wages" fill={bronze} maxBarSize={36} radius={[6, 6, 0, 0]} isAnimationActive={motion} animationDuration={700} animationEasing="ease-out" />
      </BarChart>
    </ChartFrame>
  );
}

export function ExpenseChart({ rows }: { rows: { category: string; total: number }[] }) {
  return <ShareChart rows={rows} nameKey="category" valueKey="total" formatValue={(value) => money(value)} />;
}

export function MaterialChart({ rows }: { rows: { project: string; quantity: number }[] }) {
  const motion = useChartMotion();
  return (
    <ChartFrame>
      <BarChart data={rows} margin={margin} barCategoryGap="48%">
        <CartesianGrid stroke="#f3efe8" vertical={false} />
        <XAxis dataKey="project" tick={tick} interval={0} axisLine={false} tickLine={false} />
        <YAxis width={36} tick={tick} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: "#f7f4ee" }} />
        <Bar dataKey="quantity" name="Net issued" fill={ink} maxBarSize={36} radius={[6, 6, 0, 0]} isAnimationActive={motion} animationDuration={700} animationEasing="ease-out" />
      </BarChart>
    </ChartFrame>
  );
}

export function PaymentChart({ rows }: { rows: { status: string; count: number }[] }) {
  return <ShareChart rows={rows} nameKey="status" valueKey="count" />;
}

export function MonthlyChart({ rows }: { rows: { month: string; cost: number; received: number }[] }) {
  const motion = useChartMotion();
  return (
    <ChartFrame>
      <BarChart data={rows} margin={margin} barCategoryGap="40%">
        <CartesianGrid stroke="#f3efe8" vertical={false} />
        <XAxis dataKey="month" tick={tick} axisLine={false} tickLine={false} />
        <YAxis width={48} tick={tick} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: "#f7f4ee" }} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="cost" name="Expenses" fill={clay} maxBarSize={22} radius={[4, 4, 0, 0]} isAnimationActive={motion} animationDuration={700} animationEasing="ease-out" />
        <Bar dataKey="received" name="Selling price" fill={green} maxBarSize={22} radius={[4, 4, 0, 0]} isAnimationActive={motion} animationDuration={700} animationEasing="ease-out" />
      </BarChart>
    </ChartFrame>
  );
}

export function CostChart({ rows }: { rows: { projectId: string; project: string; labour: number; materials: number; other: number }[] }) {
  const drawn = rows.filter((row) => row.labour + row.materials + row.other > 0);
  const motion = useChartMotion();
  if (drawn.length === 0) return null;
  return (
    <ChartFrame>
      <BarChart data={drawn} margin={margin} barCategoryGap="42%">
        <CartesianGrid stroke="#f3efe8" vertical={false} />
        <XAxis dataKey="project" tick={tick} interval={0} axisLine={false} tickLine={false} />
        <YAxis width={48} tick={tick} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: "#f7f4ee" }} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="labour" stackId="cost" name="Labour" fill={bronze} maxBarSize={32} isAnimationActive={motion} animationDuration={700} animationEasing="ease-out" />
        <Bar dataKey="materials" stackId="cost" name="Materials" fill={ink} maxBarSize={32} isAnimationActive={motion} animationDuration={700} animationEasing="ease-out" />
        <Bar dataKey="other" stackId="cost" name="Other" fill={sage} maxBarSize={32} radius={[4, 4, 0, 0]} isAnimationActive={motion} animationDuration={700} animationEasing="ease-out" />
      </BarChart>
    </ChartFrame>
  );
}

function ShareChart({ rows, nameKey, valueKey, formatValue }: { rows: Record<string, string | number>[]; nameKey: string; valueKey: string; formatValue?: (value: number) => string }) {
  const motion = useChartMotion();
  const total = rows.reduce((sum, row) => sum + Number(row[valueKey] ?? 0), 0);
  return (
    <div className="grid items-center gap-6 sm:grid-cols-[220px_minmax(0,1fr)]">
      <div className="relative mx-auto h-52 w-52">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={rows} dataKey={valueKey} nameKey={nameKey} innerRadius={62} outerRadius={84} paddingAngle={rows.length > 1 ? 3 : 0} stroke="none" isAnimationActive={motion} animationDuration={700} animationEasing="ease-out">
              {rows.map((row, index) => <Cell key={String(row[nameKey])} fill={palette[index % palette.length]} />)}
            </Pie>
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center px-10">
          <div className="max-w-[6.5rem] text-center">
            <p className="break-words text-sm font-semibold leading-tight tracking-[-0.03em]">{formatValue ? formatValue(total) : String(total)}</p>
            <p className="text-[11px] text-[#8a857c]">total</p>
          </div>
        </div>
      </div>
      <ul className="space-y-3">
        {rows.map((row, index) => {
          const value = Number(row[valueKey] ?? 0);
          const share = total > 0 ? Math.round((value / total) * 100) : 0;
          return (
            <li key={String(row[nameKey])}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-2 capitalize">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: palette[index % palette.length] }} />
                  <span className="truncate">{String(row[nameKey]).replaceAll("_", " ")}</span>
                </span>
                <span className="shrink-0 text-right font-medium">{formatValue ? formatValue(value) : value}</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#f3efe8]">
                <div className="h-full rounded-full" style={{ width: `${share}%`, background: palette[index % palette.length] }} />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ChartFrame({ children }: { children: ReactElement }) {
  return (
    <div className="chart-enter h-64 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}
