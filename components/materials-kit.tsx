import Link from "@/components/intent-link";
import type { ReactNode } from "react";

export function ModuleScreen({
  step,
  title,
  crumb,
  heading,
  note,
  action,
  extra,
  children,
}: {
  step: number;
  title: string;
  crumb: { href?: string; label: string }[];
  heading: string;
  note: string;
  action?: ReactNode;
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4">
      {step > 1 ? (
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-full bg-[#ead9bc] text-base font-semibold text-[#1c1c1a]">{step}</span>
          <h1 className="text-[26px] font-semibold tracking-[-0.03em] sm:text-[30px]">{title}</h1>
        </div>
      ) : null}
      <div className="rounded-[28px] border border-[#e7d3b4] bg-[linear-gradient(180deg,rgba(255,248,239,0.94),rgba(245,233,214,0.96))] p-4 shadow-[0_16px_40px_rgba(120,84,36,0.08)] sm:p-6">
        <p className="text-xs text-[#8a857c]">
          {crumb.map((item, index) => (
            <span key={item.label}>
              {index > 0 ? <span className="px-1.5">›</span> : null}
              {item.href ? <Link href={item.href} className="hover:underline">{item.label}</Link> : item.label}
            </span>
          ))}
        </p>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[22px] font-semibold tracking-[-0.03em]">{heading}</h2>
            <p className="mt-1 text-sm text-[#6f6b64]">{note}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">{action}{extra}</div>
        </div>
        <div className="mt-5 space-y-4">{children}</div>
      </div>
    </section>
  );
}

export function GoldButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex h-10 items-center gap-1 rounded-full bg-[#c6a36a] px-4 text-sm font-medium text-[#1c1c1a]">
      <span aria-hidden>+</span>
      {children}
    </Link>
  );
}

export function OutlineButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-[#e4d0b2] bg-[#fff6ea] px-4 text-sm text-[#1c1c1a]">
      <span aria-hidden className="text-[#8a857c]">+</span>
      {children}
    </Link>
  );
}

export function StatCard({ label, value, tone = "ink" }: { label: string; value: string; tone?: "ink" | "bad" | "good" }) {
  const color = tone === "bad" ? "text-[#c4554a]" : tone === "good" ? "text-[#2f7d57]" : "text-[#1c1c1a]";
  return (
    <div className="rounded-2xl border border-[#ead9bc] bg-[#fff4e4] px-4 py-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]">
      <p className="text-xs text-[#8a857c]">{label}</p>
      <p className={`mt-2 text-[26px] font-semibold leading-none tracking-[-0.03em] ${color}`}>{value}</p>
    </div>
  );
}

export function StagePanel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-[#ead9bc] bg-[#fff8ee] p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

export function StatusPill({ tone, children }: { tone: "good" | "warn" | "bad" | "muted"; children: ReactNode }) {
  const tones = {
    good: "bg-[#e5f6ec] text-[#217a45]",
    warn: "bg-[#fff4df] text-[#9a6b16]",
    bad: "bg-[#fdeceb] text-[#c4554a]",
    muted: "bg-[#f3efe8] text-[#6f6b64]",
  };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

export function SearchField({ name, defaultValue, placeholder }: { name: string; defaultValue?: string; placeholder: string }) {
  return (
    <input
      name={name}
      defaultValue={defaultValue}
      placeholder={placeholder}
      className="h-11 w-full rounded-full border border-[#e7e0d4] bg-white px-4 text-sm text-[#1c1c1a] outline-none"
    />
  );
}

export function FilterSelect({ name, defaultValue, children }: { name: string; defaultValue?: string; children: ReactNode }) {
  return (
    <select name={name} defaultValue={defaultValue} className="h-11 w-full rounded-full border border-[#e7e0d4] bg-white px-4 text-sm text-[#1c1c1a]">
      {children}
    </select>
  );
}
