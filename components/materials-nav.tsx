"use client";

import { useEffect, useRef, useState } from "react";
import Link from "@/components/intent-link";
import { usePathname } from "next/navigation";

const groups = [
  {
    title: "Store",
    items: [
      { href: "/materials", step: 1, label: "Overview", hint: "Value, stock and alerts" },
      { href: "/materials/master", step: 2, label: "Material Master", hint: "Items, stock and projects" },
      { href: "/materials/inventory", step: 5, label: "Inventory", hint: "Opening, received, issued" },
    ],
  },
  {
    title: "Buying",
    items: [
      { href: "/materials/suppliers", step: 3, label: "Suppliers", hint: "Who the studio buys from" },
      { href: "/materials/purchases", step: 4, label: "Purchases", hint: "Invoices and stock inward" },
      { href: "/materials/prices", step: 8, label: "Price Database", hint: "Excel list and versions" },
    ],
  },
  {
    title: "Site",
    items: [
      { href: "/materials/allocation", step: 6, label: "Project Allocation", hint: "Issued and consumed" },
      { href: "/materials/benchmark", step: 7, label: "Price Benchmark", hint: "Rates and variation" },
    ],
  },
];

const links = groups.flatMap((group) => group.items);

function isCurrent(path: string, href: string) {
  if (href === "/materials") return path === "/materials";
  return path === href || path.startsWith(`${href}/`);
}

export function MaterialsNav() {
  const path = usePathname();
  const current = links.find((link) => isCurrent(path, link.href)) ?? links[0];
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [path]);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative z-30">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((value) => !value)}
        className="flex w-auto max-w-[210px] items-center justify-between gap-3 rounded-2xl bg-[#241f1b] px-3 py-2 text-left text-white shadow-[0_10px_30px_rgba(36,31,27,0.18)] sm:max-w-none sm:min-w-[240px]"
      >
        <span className="flex min-w-0 items-center gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#c6a36a] text-sm font-semibold text-[#1c1c1a]">{current.step}</span>
          <span className="min-w-0">
            <span className="block text-[10px] tracking-[0.2em] text-[#c6a36a]">MATERIALS</span>
            <span className="block truncate text-sm font-medium">{current.label}</span>
          </span>
        </span>
        <span className="shrink-0 text-xs text-[#d9c7a6]">{open ? "Close" : "Browse"}</span>
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 top-[calc(100%+8px)] grid w-[min(640px,calc(100vw-2.5rem))] gap-3 rounded-3xl bg-[#241f1b] p-3 text-[#f6efe4] shadow-[0_18px_50px_rgba(36,31,27,0.28)] sm:grid-cols-3">
          {groups.map((group) => (
            <div key={group.title} className="rounded-2xl bg-[#2d2823] p-3">
              <p className="px-2 text-[10px] tracking-[0.18em] text-[#c6a36a]">{group.title}</p>
              <ul className="mt-2 space-y-1">
                {group.items.map((item) => {
                  const active = isCurrent(path, item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        role="menuitem"
                        className={`block rounded-xl px-2 py-2 ${active ? "bg-[#c6a36a] text-[#1c1c1a]" : "hover:bg-[#3a342e]"}`}
                      >
                        <span className="flex items-center gap-2 text-sm font-medium">
                          <span className={`grid h-5 w-5 place-items-center rounded-full text-[11px] ${active ? "bg-[#241f1b] text-[#f6efe4]" : "bg-[#241f1b] text-[#c6a36a]"}`}>{item.step}</span>
                          {item.label}
                        </span>
                        <span className={`mt-0.5 block pl-7 text-xs ${active ? "text-[#3a342e]" : "text-[#b7ab9c]"}`}>{item.hint}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
