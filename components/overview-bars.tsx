import { money } from "@/lib/format";

const tones = ["#3d4f3a", "#2f7d57", "#c4a574", "#d7e7d4"];

export function OverviewBars({
  budget,
  received,
  spent,
  remaining,
}: {
  budget: number;
  received: number;
  spent: number;
  remaining: number;
}) {
  const rows = [
    { name: "Budget", value: budget },
    { name: "Selling price", value: received },
    { name: "Spent", value: spent },
    { name: "Deviation", value: remaining },
  ];
  const peak = Math.max(1, ...rows.map((row) => row.value));

  return (
    <div>
      <ul className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {rows.map((row) => (
          <li key={row.name} className="min-w-0 rounded-2xl bg-[#f7f4ee] px-3 py-2.5">
            <p className="text-[11px] text-[#6f6b64]">{row.name}</p>
            <p className="mt-1 break-words text-sm font-semibold leading-tight tracking-[-0.02em] text-[#1c1c1a]">{money(row.value)}</p>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex h-40 items-end gap-3 sm:gap-6">
        {rows.map((row, index) => (
          <div key={row.name} className="flex min-w-0 flex-1 flex-col items-center justify-end">
            <div className="flex h-28 w-full items-end justify-center">
              <div
                className="meter-col w-8 rounded-t-lg sm:w-14"
                style={{
                  height: row.value > 0 ? `${Math.max(12, (row.value / peak) * 100)}%` : "18px",
                  background: row.value > 0 ? tones[index] : "#e7e1d6",
                }}
              />
            </div>
            <p className="mt-2 text-center text-[11px] leading-tight text-[#6f6b64] sm:text-xs">{row.name}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
