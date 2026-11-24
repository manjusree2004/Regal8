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
    { name: "Received", value: received },
    { name: "Spent", value: spent },
    { name: "Remaining", value: remaining },
  ];
  const peak = Math.max(1, ...rows.map((row) => row.value));

  return (
    <div className="flex h-64 items-end gap-3 sm:gap-6">
      {rows.map((row, index) => (
        <div key={row.name} className="flex min-w-0 flex-1 flex-col items-center justify-end">
          <p className="mb-2 text-center text-xs font-semibold sm:text-sm">{compact(row.value)}</p>
          <div className="flex h-40 w-full items-end justify-center">
            <div
              className="w-10 rounded-t-lg sm:w-14"
              style={{
                height: row.value > 0 ? `${Math.max(12, (row.value / peak) * 100)}%` : "18px",
                background: row.value > 0 ? tones[index] : "#e7e1d6",
              }}
            />
          </div>
          <p className="mt-3 text-center text-xs text-[#6f6b64]">{row.name}</p>
        </div>
      ))}
    </div>
  );
}

function compact(value: number) {
  if (value >= 1000) return money(value).replace(/\.00$/, "");
  return money(value);
}
