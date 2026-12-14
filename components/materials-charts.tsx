"use client";

import { useEffect, useState } from "react";
import { Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const colorFor: Record<string, string> = {
  "In Stock": "#3c9d63",
  "Low Stock": "#e0b15a",
  "Out of Stock": "#a87432",
  Inactive: "#c5bfb6",
};

function useMotion() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    setOn(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  return on;
}

export function StockDonut({ slices }: { slices: { name: string; value: number }[] }) {
  const motion = useMotion();
  const drawn = slices.filter((slice) => slice.value > 0);
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[200px_minmax(0,1fr)]">
      <div className="relative mx-auto h-48 w-48">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={drawn.length ? drawn : [{ name: "None", value: 1 }]} dataKey="value" nameKey="name" innerRadius={58} outerRadius={84} stroke="none" paddingAngle={drawn.length > 1 ? 2 : 0} isAnimationActive={motion}>
              {(drawn.length ? drawn : [{ name: "None", value: 1 }]).map((slice) => (
                <Cell key={slice.name} fill={drawn.length ? colorFor[slice.name] ?? "#c5bfb6" : "#f3efe8"} />
              ))}
            </Pie>
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <div className="text-center">
            <p className="text-[32px] font-semibold leading-none tracking-[-0.04em]">{total}</p>
            <p className="text-[11px] text-[#8a857c]">Materials</p>
          </div>
        </div>
      </div>
      <ul className="space-y-2 text-sm">
        {slices.map((slice) => (
          <li key={slice.name} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: colorFor[slice.name] ?? "#c5bfb6" }} />
              {slice.name}
            </span>
            <span className="font-medium">{slice.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PriceTrend({ points }: { points: { label: string; price: number }[] }) {
  const motion = useMotion();
  if (points.length < 2) {
    return <p className="text-sm text-[#6f6b64]">Insufficient price history. A comparison needs two different rates for the same material.</p>;
  }
  return (
    <div className="h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#6f6b64" }} axisLine={false} tickLine={false} />
          <YAxis width={48} tick={{ fontSize: 11, fill: "#6f6b64" }} axisLine={false} tickLine={false} />
          <Tooltip />
          <Line type="monotone" dataKey="price" name="Rate" stroke="#1c1c1a" strokeWidth={2} dot={{ r: 4, fill: "#c4a574" }} isAnimationActive={motion} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
