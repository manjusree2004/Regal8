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
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#ead9bc] text-base font-semibold text-[#1c1c1a]">{step}</span>
          <h1 className="min-w-0 break-words text-[22px] font-semibold tracking-[-0.03em] sm:text-[30px]">{title}</h1>
        </div>
      ) : null}
      <div className="rounded-[28px] border border-white/70 bg-[rgba(255,251,246,0.72)] p-4 shadow-[0_8px_22px_rgba(90,60,20,0.04)] sm:p-6">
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
            <h2 className="break-words text-[22px] font-semibold tracking-[-0.03em]">{heading}</h2>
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
    <Link href={href} className="inline-flex h-auto min-h-10 max-w-full items-center gap-1 whitespace-normal rounded-full bg-[#c6a36a] px-4 py-2 text-center text-sm font-medium leading-snug text-[#1c1c1a]">
      <span aria-hidden>+</span>
      {children}
    </Link>
  );
}

export function OutlineButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex h-auto min-h-11 w-full min-w-0 items-center justify-center gap-2 whitespace-normal rounded-full border border-white/50 bg-[rgba(255,255,255,0.2)] px-3 py-2 text-center text-sm leading-snug text-[#1c1c1a]">
      <span aria-hidden className="text-[#8a857c]">+</span>
      {children}
    </Link>
  );
}

export function StatCard({ label, value, tone = "ink", icon }: { label: string; value: string; tone?: "ink" | "bad" | "good"; icon?: ReactNode }) {
  const color = tone === "bad" ? "text-[#d15a4a]" : tone === "good" ? "text-[#2f7d57]" : "text-[#1c1c1a]";
  const wash = tone === "bad"
    ? "bg-[linear-gradient(180deg,rgba(255,247,245,0.94),rgba(253,228,224,0.9))]"
    : tone === "good"
      ? "bg-[linear-gradient(180deg,rgba(245,251,247,0.94),rgba(225,244,232,0.9))]"
      : "bg-[linear-gradient(180deg,rgba(255,250,243,0.94),rgba(246,234,214,0.9))]";
  const badge = tone === "bad" ? "bg-[#f8d5ce] text-[#c4554a]" : tone === "good" ? "bg-[#d7f0e0] text-[#217a45]" : "bg-[#f3e2c4] text-[#8a6232]";
  return (
    <div className={`flex min-w-0 items-center gap-3 rounded-[20px] border border-white/70 px-3 py-4 shadow-[0_8px_22px_rgba(90,60,20,0.05)] sm:px-4 ${wash}`}>
      {icon ? <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl sm:h-11 sm:w-11 ${badge}`}>{icon}</span> : null}
      <span className="min-w-0">
        <p className="text-xs leading-4 text-[#8a857c]">{label}</p>
        <p className={`mt-1 break-words text-[22px] font-semibold leading-none tracking-[-0.03em] sm:text-[26px] ${color}`}>{value}</p>
      </span>
    </div>
  );
}

export function StagePanel({ title, action, icon, children }: { title: string; action?: ReactNode; icon?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-[22px] border border-white/70 bg-[rgba(255,251,246,0.86)] p-4 shadow-[0_8px_22px_rgba(90,60,20,0.05)]">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          {icon ? <span className="text-[#8a6232]">{icon}</span> : null}
          {title}
        </h3>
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
      className="h-11 w-full rounded-full border border-white/50 bg-[rgba(255,255,255,0.28)] px-4 text-sm text-[#1c1c1a] outline-none"
    />
  );
}

export function FilterSelect({ name, defaultValue, children }: { name: string; defaultValue?: string; children: ReactNode }) {
  return (
    <select name={name} defaultValue={defaultValue} className="h-11 w-full rounded-full border border-white/50 bg-[rgba(255,255,255,0.28)] px-4 text-sm text-[#1c1c1a]">
      {children}
    </select>
  );
}
