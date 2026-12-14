import Link from "next/link";

export function SpecTable({ rows }: { rows: { label: string; value: React.ReactNode }[] }) {
  const visible = rows.filter((row) => row.value !== null && row.value !== undefined && row.value !== "" && row.value !== false);
  if (visible.length === 0) return null;
  return (
    <div className="overflow-hidden rounded-[22px] border border-[#e6e1d8] bg-white">
      <table className="w-full border-collapse text-sm">
        <tbody>
          {visible.map((row) => (
            <tr key={row.label} className="border-t border-[#f0ece6] first:border-t-0">
              <th className="w-[40%] bg-[#fbf9f6] px-4 py-3 text-left align-top font-medium text-[#6f6b64]">{row.label}</th>
              <td className="px-4 py-3 align-top text-[#1c1c1a]">{row.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function centeredColumn(column: string) {
  return column === "Delete" || column === "Access";
}

export function DataTable({
  columns,
  rows,
  empty,
}: {
  columns: string[];
  rows: { key: string; href?: string; cells: React.ReactNode[] }[];
  empty: string;
}) {
  if (rows.length === 0) {
    return (
      <div className="w-full max-w-full overflow-x-auto overscroll-x-contain rounded-[22px] border border-[#e6e1d8] bg-white">
        <table className="w-full min-w-[36rem] border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#e6e1d8] bg-[#fbf9f6] text-left text-xs tracking-[0.08em] text-[#8a857c]">
              {columns.map((column) => (
                <th key={column || "actions"} className={`px-4 py-3 font-medium ${centeredColumn(column) ? "text-center" : ""}`}>{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colSpan={columns.length} className="px-4 py-10 text-sm text-[#8a857c]">{empty}</td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <div className="w-full max-w-full overflow-x-auto overscroll-x-contain rounded-[22px] border border-[#e6e1d8] bg-white">
      <table className="w-full min-w-[36rem] border-collapse text-sm">
        <thead>
          <tr className="border-b border-[#e6e1d8] bg-[#fbf9f6] text-left text-xs tracking-[0.08em] text-[#8a857c]">
            {columns.map((column) => (
              <th key={column} className={`px-4 py-3 font-medium ${centeredColumn(column) ? "text-center" : ""}`}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="border-t border-[#f0ece6] transition-colors duration-150 first:border-t-0 hover:bg-[#fbf9f6]">
              {row.cells.map((cell, index) => {
                const centered = centeredColumn(columns[index] ?? "");
                const content = index === 0 && row.href ? (
                  <Link href={row.href} className="font-medium underline-offset-4 hover:underline">{cell}</Link>
                ) : cell;
                return (
                  <td key={`${row.key}-${index}`} className={`px-4 py-3 align-middle text-[#1c1c1a] ${centered ? "text-center" : ""}`}>
                    {centered ? <div className="flex justify-center">{content}</div> : content}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
