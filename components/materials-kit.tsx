import Link from "@/components/intent-link";
import type { ReactNode } from "react";

export function StageHead({
  step,
  title,
  note,
  action,
}: {
  step: string;
  title: string;
  note: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-xs font-medium tracking-[0.14em] text-[#a68456]">{step}</p>
        <h1 className="mt-1 text-[32px] font-semibold tracking-[-0.03em]">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6f6b64]">{note}</p>
      </div>
      {action}
    </div>
  );
}

export function GoldButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex h-11 items-center rounded-full bg-[#c4a574] px-4 text-sm font-medium text-[#1c1c1a]">
      {children}
    </Link>
  );
}

export function StatCard({ label, value, hint, href }: { label: string; value: string; hint?: string; href?: string }) {
  const body = (
    <>
      <span className="text-xs text-[#8a857c]">{label}</span>
      <span className="mt-2 block text-[28px] font-semibold leading-none tracking-[-0.03em]">{value}</span>
      {hint ? <span className="mt-2 block text-xs text-[#6f6b64]">{hint}</span> : null}
    </>
  );
  const className = "rounded-[22px] border border-[#e6e1d8] bg-white px-4 py-4 shadow-[0_1px_0_rgba(28,28,26,0.03)]";
  return href ? <Link href={href} className={className}>{body}</Link> : <div className={className}>{body}</div>;
}

export function StagePanel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-[22px] border border-[#e6e1d8] bg-white p-4 shadow-[0_1px_0_rgba(28,28,26,0.03)]">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function StatusPill({ tone, children }: { tone: "good" | "warn" | "bad" | "muted"; children: ReactNode }) {
  const tones = {
    good: "bg-[#e7f3ec] text-[#246846]",
    warn: "bg-[#f8f1e4] text-[#8a6a32]",
    bad: "bg-[#f8ebe8] text-[#8a4032]",
    muted: "bg-[#f3efe8] text-[#6f6b64]",
  };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}
