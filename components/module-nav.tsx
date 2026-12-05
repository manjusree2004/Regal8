"use client";

import Link from "@/components/intent-link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

export function ModuleBar({ title, note, children }: { title: string; note: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[32px] font-semibold tracking-[-0.03em]">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6f6b64]">{note}</p>
      </div>
      <div className="flex flex-wrap items-end gap-2">{children}</div>
    </div>
  );
}

export function ActionMenu({ label, items }: { label: string; items: { href: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  // On a phone the button sits at the left edge, and a menu that opens leftwards from its right
  // side ran off the screen. Open towards whichever side has room.
  const [fromLeft, setFromLeft] = useState(false);
  if (items.length === 0) return null;

  return (
    <div className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={(event) => {
          setFromLeft(event.currentTarget.getBoundingClientRect().right < 232);
          setOpen((value) => !value);
        }}
        className="h-11 rounded-full border border-[#e6e1d8] bg-white px-4 text-sm shadow-sm"
      >
        {label}
      </button>
      {open ? (
        <div className={`absolute ${fromLeft ? "left-0" : "right-0"} z-20 mt-2 min-w-52 max-w-[calc(100vw-2rem)] rounded-2xl border border-[#e6e1d8] bg-[#fffdf9] p-1 shadow-[0_16px_40px_rgba(28,28,26,0.12)]`}>
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className="block rounded-xl px-3 py-2.5 text-sm hover:bg-[#f6f1e8]"
            >
              {item.label}
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function RecordSelect({ value }: { value: string }) {
  const router = useRouter();

  return (
    <label className="text-xs text-[#6f6b64]">
      Record
      <select
        value={value}
        aria-label="Record"
        onChange={(event) => {
          const next = event.target.value;
          if (next === "new") {
            router.push("/materials/new");
            return;
          }
          if (next === "suppliers") {
            router.push("/materials/suppliers");
            return;
          }
          if (next === "use") {
            router.push("/materials/consumption");
            return;
          }
          const params = new URLSearchParams(window.location.search);
          if (next) params.set("record", next);
          else params.delete("record");
          const query = params.toString();
          router.push(query ? `/materials?${query}` : "/materials");
        }}
        className="mt-1 block h-11 min-w-44 rounded-full border border-[#e6e1d8] bg-white px-3 text-sm text-[#1c1c1a] shadow-sm"
      >
        <option value="">Choose what to record</option>
        <option value="receive">Receive stock</option>
        <option value="issue">Issue to a project</option>
        <option value="return">Return from a project</option>
        <option value="loss">Damage or waste</option>
        <option value="adjust">Adjust stock</option>
        <option value="new">Add material</option>
        <option value="suppliers">Suppliers</option>
        <option value="use">Project use</option>
      </select>
    </label>
  );
}

export function JumpSelect({
  label,
  param,
  value,
  path,
  options,
}: {
  label: string;
  param: string;
  value: string;
  path: string;
  options: { value: string; label: string }[];
}) {
  const router = useRouter();

  return (
    <label className="text-xs text-[#6f6b64]">
      {label}
      <select
        value={value}
        aria-label={label}
        onChange={(event) => {
          const params = new URLSearchParams(window.location.search);
          if (event.target.value) params.set(param, event.target.value);
          else params.delete(param);
          const query = params.toString();
          router.push(query ? `${path}?${query}` : path);
        }}
        className="mt-1 block h-11 min-w-40 rounded-full border border-[#e6e1d8] bg-white px-3 text-sm text-[#1c1c1a] shadow-sm"
      >
        {options.map((option) => (
          <option key={option.value || "all"} value={option.value}>{option.label}</option>
        ))}
      </select>
    </label>
  );
}
