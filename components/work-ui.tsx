import type { ReactNode } from "react";
import Link from "@/components/intent-link";
import { StatusPill } from "@/components/status-mark";

export function ProgressBar({ percent }: { percent: number }) {
  const width = Math.max(0, Math.min(100, percent));
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#f3f0ea]" aria-hidden="true">
      <div className="h-full rounded-full bg-[#c4a574]" style={{ width: `${width}%` }} />
    </div>
  );
}

export function WorkRow({
  href,
  index,
  title,
  meta,
  percent,
  status,
}: {
  href: string;
  index?: string;
  title: string;
  meta: string;
  percent: number;
  status: string;
}) {
  return (
    <Link href={href} className="flex items-center gap-3 border-b border-[#f0ece6] px-4 py-3 last:border-b-0 hover:bg-[#fbf9f6]">
      {index ? <span className="w-8 shrink-0 text-xs text-[#8a857c]">{index}</span> : null}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{title}</span>
        <span className="mt-1 block text-xs text-[#6f6b64]">{meta}</span>
        <span className="mt-2 block max-w-xs"><ProgressBar percent={percent} /></span>
      </span>
      <span className="hidden text-xs text-[#6f6b64] sm:block">{percent}%</span>
      <StatusPill status={status} />
      <span aria-hidden="true" className="text-[#c4a574]">›</span>
    </Link>
  );
}

export function hierarchyMissing(message?: string | null) {
  return Boolean(message && /work_stages|schema cache|does not exist|could not find the table/i.test(message));
}

const field = "mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-sm text-[#1c1c1a]";

export function Field({ label, name, type = "text", defaultValue = "", required = false }: { label: string; name: string; type?: string; defaultValue?: string; required?: boolean }) {
  return (
    <label className="block text-sm text-[#6f6b64]">
      {label}
      <input name={name} type={type} defaultValue={defaultValue} required={required} className={field} />
    </label>
  );
}

export function Choice({ label, name, defaultValue = "", children }: { label: string; name: string; defaultValue?: string; children: ReactNode }) {
  return (
    <label className="block text-sm text-[#6f6b64]">
      {label}
      <select name={name} defaultValue={defaultValue} className={field}>{children}</select>
    </label>
  );
}

export function StatusOptions() {
  return (
    <>
      <option value="pending">Pending</option>
      <option value="in_progress">In progress</option>
      <option value="delayed">Delayed</option>
      <option value="completed">Completed</option>
    </>
  );
}
