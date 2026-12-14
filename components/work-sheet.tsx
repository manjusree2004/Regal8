import { Children, isValidElement, type ReactNode } from "react";
import Link from "@/components/intent-link";
import { StatusPill } from "@/components/status-mark";

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  const letters = parts.map((part) => part[0]?.toUpperCase() ?? "").join("");
  return letters || "?";
}

export function daysSince(start: string | null, today: string) {
  if (!start) return null;
  const from = Date.parse(`${start.slice(0, 10)}T00:00:00Z`);
  const to = Date.parse(`${today}T00:00:00Z`);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
  return Math.max(0, Math.round((to - from) / 86400000));
}

export function WorkSheet({
  crumbs,
  title,
  percent,
  facts,
  tabs,
  action,
  notice,
  error,
  children,
}: {
  crumbs: { href?: string; label: string }[];
  title: string;
  percent: number;
  facts: { label: string; value: string }[];
  tabs: { href: string; label: string; active: boolean }[];
  action?: ReactNode;
  notice?: string | null;
  error?: string | null;
  children: ReactNode;
}) {
  const width = Math.max(0, Math.min(100, percent));
  return (
    <section className="min-w-0 max-w-full rounded-[28px] border border-[#e6e1d8] bg-[#fbfaf7]">
      <div className="px-4 pt-5 sm:px-6">
        <p className="break-words text-xs leading-5 text-[#8a857c]">
          {crumbs.map((crumb, index) => (
            <span key={`${crumb.label}-${index}`}>
              {index > 0 ? <span> / </span> : null}
              {crumb.href ? <Link href={crumb.href} className="hover:underline">{crumb.label}</Link> : crumb.label}
            </span>
          ))}
        </p>
        <div className="mt-3 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
          <div className="min-w-0">
            <h1 className="break-words text-[28px] font-semibold leading-tight tracking-[-0.03em] sm:text-[32px]">{title}</h1>
            <p className="mt-3 text-sm font-medium">{width}% Complete</p>
            <div className="mt-2 h-2 w-full max-w-md overflow-hidden rounded-full bg-[#ece7df]">
              <div className="h-full rounded-full bg-[#c4a574]" style={{ width: `${width}%` }} />
            </div>
          </div>
          <dl className="grid gap-1.5 text-sm sm:text-right">
            {facts.map((fact) => (
              <div key={fact.label}>
                <dt className="inline text-[#8a857c]">{fact.label}: </dt>
                <dd className="inline font-medium text-[#1c1c1a]">{fact.value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {tabs.map((tab) => (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={tab.active ? "page" : undefined}
                className={`inline-flex h-9 items-center rounded-full px-3.5 text-sm ${tab.active ? "bg-[#1c1c1a] text-white" : "border border-[#e6e1d8] bg-white text-[#4d4a45]"}`}
              >
                {tab.label}
              </Link>
            ))}
          </div>
          {action ? <div className="self-start">{action}</div> : null}
        </div>
        {notice ? <p className="mt-3 text-sm text-[#2f7d57]">{notice}</p> : null}
        {error ? <p className="mt-3 text-sm text-[#8a4032]">{error}</p> : null}
      </div>
      <div className="min-w-0 p-3 sm:p-5">{children}</div>
    </section>
  );
}

export function PersonMark({ name }: { name: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="grid h-7 w-7 place-items-center rounded-full bg-[#f3e6cf] text-[10px] font-semibold text-[#8a6232]">{initials(name)}</span>
      <span className="truncate text-sm">{name}</span>
    </span>
  );
}

export function MiniMeter({ percent }: { percent: number }) {
  const width = Math.max(0, Math.min(100, percent));
  const tone = width >= 100 ? "bg-[#2f7d57]" : width > 0 ? "bg-[#c4a574]" : "bg-transparent";
  return (
    <span className="inline-flex min-w-[7.5rem] items-center gap-2">
      <span className="w-9 text-xs text-[#6f6b64]">{width}%</span>
      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-[#ece7df]">
        <span className={`block h-full rounded-full ${tone}`} style={{ width: `${width}%` }} />
      </span>
    </span>
  );
}

export function SheetTable({ columns, children }: { columns: string[]; children: ReactNode }) {
  const rows = Children.toArray(children);
  return (
    <>
      <div className="space-y-2 md:hidden">
        {rows.map((row, rowIndex) => {
          if (!isValidElement<{ children?: ReactNode }>(row)) return <div key={rowIndex}>{row}</div>;
          const cells = Children.toArray(row.props.children).filter((cell) => isValidElement<{ children?: ReactNode; colSpan?: number }>(cell));
          if (cells.length <= 1) {
            const only = cells[0];
            return (
              <div key={rowIndex} className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-6 text-sm text-[#6f6b64]">
                {isValidElement<{ children?: ReactNode }>(only) ? only.props.children : null}
              </div>
            );
          }
          return (
            <div key={rowIndex} className="relative rounded-2xl border border-[#e6e1d8] bg-white px-4 py-2">
              {cells.map((cell, index) => {
                if (!isValidElement<{ children?: ReactNode }>(cell)) return null;
                const label = columns[index] ?? "";
                if (!label) return null;
                return (
                  <div key={`${rowIndex}-${index}`} className="flex items-center justify-between gap-3 border-b border-[#f0ece6] py-2.5 last:border-b-0">
                    {label ? <span className="shrink-0 text-xs text-[#8a857c]">{label}</span> : <span />}
                    <div className="min-w-0 text-right text-sm">{cell.props.children}</div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      <div className="hidden w-full max-w-full overflow-x-auto overscroll-x-contain rounded-2xl border border-[#e6e1d8] bg-white md:block">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <thead>
            <tr className="border-b border-[#f0ece6] text-xs text-[#8a857c]">
              {columns.map((column) => <th key={column} className="px-4 py-3 font-medium">{column}</th>)}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </>
  );
}

export function StatusCell({ status }: { status: string }) {
  return <StatusPill status={status} />;
}
