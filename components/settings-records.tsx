import Link from "@/components/intent-link";
import { DataTable } from "@/components/studio-table";

export type SettingsRecord = {
  key: string;
  href?: string;
  title: string;
  subtitle?: string;
  status?: React.ReactNode;
  details: { label: string; value: React.ReactNode }[];
  actions?: React.ReactNode;
  cells: React.ReactNode[];
};

export function SettingsRecords({
  columns,
  rows,
  empty,
}: {
  columns: string[];
  rows: SettingsRecord[];
  empty: string;
}) {
  if (rows.length === 0) {
    return <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-8 text-sm text-[#6f6b64]">{empty}</p>;
  }

  return (
    <>
      <div className="hidden md:block">
        <DataTable columns={columns} empty={empty} rows={rows.map((row) => ({ key: row.key, href: row.href, cells: row.cells }))} />
      </div>
      <ul className="space-y-2 md:hidden">
        {rows.map((row) => (
          <li key={row.key} className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                {row.href ? (
                  <Link href={row.href} className="block truncate text-sm font-medium underline-offset-4 hover:underline">{row.title}</Link>
                ) : (
                  <p className="truncate text-sm font-medium">{row.title}</p>
                )}
                {row.subtitle ? <p className="mt-0.5 truncate text-xs text-[#6f6b64]">{row.subtitle}</p> : null}
              </div>
              {row.status}
            </div>
            {row.details.length > 0 ? (
              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                {row.details.map((detail) => (
                  <div key={detail.label} className="min-w-0">
                    <dt className="text-[#8a857c]">{detail.label}</dt>
                    <dd className="mt-0.5 truncate text-[#1c1c1a]">{detail.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {row.actions ? <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[#f0ece6] pt-3">{row.actions}</div> : null}
          </li>
        ))}
      </ul>
    </>
  );
}
