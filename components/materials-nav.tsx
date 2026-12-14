"use client";

import Link from "@/components/intent-link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/materials", label: "Overview" },
  { href: "/materials/master", label: "Material master" },
  { href: "/materials/suppliers", label: "Suppliers" },
  { href: "/materials/purchases", label: "Purchases" },
  { href: "/materials/inventory", label: "Inventory" },
  { href: "/materials/allocation", label: "Project allocation" },
  { href: "/materials/benchmark", label: "Price benchmark" },
  { href: "/materials/prices", label: "Price list" },
];

export function MaterialsNav() {
  const path = usePathname();
  return (
    <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="Materials">
      {links.map((link) => {
        const current = link.href === "/materials"
          ? path === "/materials"
          : path === link.href || path.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${current ? "border-[#1c1c1a] bg-[#1c1c1a] text-white" : "border-[#e6e1d8] bg-white text-[#1c1c1a]"}`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
