import Link from "@/components/intent-link";

export function Momentum({
  percent,
  completed,
  open,
  months,
  message,
  empty,
}: {
  percent: number | null;
  completed: number;
  open: number;
  months: { label: string; count: number }[];
  message: string | null;
  empty: boolean;
}) {
  const angle = percent === null ? 0 : Math.max(0, Math.min(100, percent)) * 3.6;

  return (
    <Link href="/progress" className="block rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 hover:border-[#d9d3c8]">
      <div className="flex items-center gap-3">
        <div
          className="grid h-14 w-14 shrink-0 place-items-center rounded-full"
          style={{ background: `conic-gradient(#2f7d57 ${angle}deg, #e7e2d8 0deg)` }}
        >
          <div className="grid h-10 w-10 place-items-center rounded-full bg-white text-[13px] font-semibold">
            {percent === null ? "—" : `${percent}%`}
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] tracking-[0.16em] text-[#8a857c]">STUDIO PROGRESS</p>
          <p className="truncate text-sm text-[#1c1c1a]">
            {empty ? "No progress on record" : `${completed} completed · ${open} open`}
          </p>
          <p className="truncate text-xs text-[#6f6b64]">
            {message ?? "Progress appears when tasks are saved."}
          </p>
        </div>
        {months.length > 0 ? <MonthBars months={months} /> : null}
      </div>
    </Link>
  );
}

function MonthBars({ months }: { months: { label: string; count: number }[] }) {
  const peak = Math.max(1, ...months.map((month) => month.count));
  return (
    <div className="hidden h-12 items-end gap-1.5 sm:flex">
      {months.map((month) => (
        <div key={month.label} className="flex w-6 flex-col items-center justify-end">
          <span
            className="w-full rounded-t"
            style={{
              height: `${month.count === 0 ? 8 : Math.max(8, (month.count / peak) * 28)}px`,
              background: month.count === 0 ? "#d7ebe1" : "#2f7d57",
            }}
          />
          <span className="mt-0.5 text-[9px] text-[#8a857c]">{month.label}</span>
        </div>
      ))}
    </div>
  );
}
