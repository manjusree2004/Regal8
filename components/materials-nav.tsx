"use client";

import Link from "@/components/intent-link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/materials", label: "Overview" },
  { href: "/materials/master", label: "Material Master" },
  { href: "/materials/suppliers", label: "Suppliers" },
  { href: "/materials/purchases", label: "Purchases" },
  { href: "/materials/inventory", label: "Inventory" },
  { href: "/materials/allocation", label: "Project Allocation" },
  { href: "/materials/benchmark", label: "Price Benchmark" },
  { href: "/materials/prices", label: "Price Database" },
];

export function MaterialsNav() {
  const path = usePathname();
  return (
    <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="Materials">
      {links.map((link, index) => {
        const current = link.href === "/materials"
          ? path === "/materials"
          : path === link.href || path.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${current ? "border-[#1c1c1a] bg-[#1c1c1a] text-white" : "border-[#e6e1d8] bg-white text-[#1c1c1a]"}`}
          >
            <span className={`grid h-5 w-5 place-items-center rounded-full text-[11px] ${current ? "bg-[#c4a574] text-[#1c1c1a]" : "bg-[#f3efe8] text-[#6f6b64]"}`}>{index + 1}</span>
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
