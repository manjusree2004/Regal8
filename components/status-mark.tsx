import Link from "next/link";
import { statusTone } from "@/lib/status-tone";

export function StatusPill({ status }: { status: string }) {
  const tone = statusTone(status);
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium leading-none tracking-normal ${tone.soft}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${tone.dot}`} aria-hidden="true" />
      {tone.label}
    </span>
  );
}

export function StatusChip({
  href,
  status,
  label,
  count,
  active,
}: {
  href: string;
  status: string;
  label: string;
  count?: number;
  active: boolean;
}) {
  const tone = status === "all" ? null : statusTone(status);
  const face = active ? (tone?.solid ?? "bg-[#1c1c1a] text-white") : "border border-[#e6e1d8] bg-white text-[#4d4a45]";
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sm ${face}`}
    >
      {tone ? <span className={`h-2 w-2 rounded-full ${active ? "bg-current" : tone.dot}`} aria-hidden="true" /> : null}
      <span>{label}</span>
      {count !== undefined ? <span className={active ? "opacity-80" : "text-[#8a857c]"}>{count}</span> : null}
    </Link>
  );
}
