"use client";

import { useState, type ReactNode } from "react";

export function FoldSection({ title, startOpen = false, children }: { title: string; startOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <div className="overflow-hidden rounded-2xl border border-[#e6e1d8] bg-white">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left"
      >
        <span className="text-sm font-medium">{title}</span>
        <span aria-hidden="true" className={`text-lg leading-none text-[#c4a574] transition-transform ${open ? "rotate-90" : ""}`}>›</span>
      </button>
      {open ? <div className="border-t border-[#f0ece6]">{children}</div> : null}
    </div>
  );
}
