"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";

export function FoldArrow({ open, label, onClick }: { open: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-label={label}
      onClick={onClick}
      className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-[#e6e1d8] bg-[#fbfaf7] text-[#1c1c1a] transition hover:-translate-y-0.5 hover:border-[#c4a574]"
    >
      <svg className={`transition ${open ? "rotate-90" : ""}`} width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M6 3.5 10.5 8 6 12.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

export type ProjectGroup = {
  id: string;
  name: string;
  count: number;
  note?: string;
  href?: string;
  panel: ReactNode;
};

export function ProjectStacks({
  groups,
  empty,
  plain = false,
  initialOpen = null,
}: {
  groups: ProjectGroup[];
  empty: string;
  plain?: boolean;
  initialOpen?: string | null;
}) {
  const [openId, setOpenId] = useState<string | null>(initialOpen);
  if (groups.length === 0) {
    return <p className={plain ? "py-3 text-sm text-[#8a857c]" : "rounded-[22px] border border-[#e6e1d8] bg-white px-5 py-8 text-sm text-[#8a857c]"}>{empty}</p>;
  }

  const list = (
    <ul className="divide-y divide-[#f0ece6]">
      {groups.map((group) => {
        const open = openId === group.id;
        return (
          <li key={group.id}>
            <div className={`flex items-center gap-3 ${plain ? "py-3" : "px-4 py-3"}`}>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#f3efe8] text-xs font-semibold text-[#6d5b3f]">
                {group.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                {group.href ? (
                  <Link href={group.href} className="block truncate text-sm font-medium underline-offset-4 hover:underline">{group.name}</Link>
                ) : (
                  <p className="truncate text-sm font-medium">{group.name}</p>
                )}
                <p className="text-xs text-[#8a857c]">{group.note ?? `${group.count} ${group.count === 1 ? "record" : "records"}`}</p>
              </div>
              <FoldArrow
                open={open}
                label={open ? `Hide ${group.name}` : `Show ${group.name}`}
                onClick={() => setOpenId(open ? null : group.id)}
              />
            </div>
            {open ? <div className={`border-t border-[#f0ece6] bg-[#fbfaf7] py-3 ${plain ? "" : "px-3"}`}>{group.panel}</div> : null}
          </li>
        );
      })}
    </ul>
  );

  if (plain) return list;
  return <div className="overflow-hidden rounded-[22px] border border-[#e6e1d8] bg-white">{list}</div>;
}
