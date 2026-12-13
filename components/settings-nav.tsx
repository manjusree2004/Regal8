"use client";

import Link from "@/components/intent-link";
import { usePathname, useSearchParams } from "next/navigation";

type Match = (pathname: string, section: string | null) => boolean;

const groups: {
  id: string;
  label: string;
  admin?: boolean;
  links: { href: string; label: string; admin?: boolean; active: Match }[];
}[] = [
  {
    id: "users",
    label: "User management",
    admin: true,
    links: [
      {
        href: "/settings/users",
        label: "User list",
        active: (pathname) => pathname === "/settings/users" || /^\/settings\/users\/(?!new(?:\/|$))[^/]+/.test(pathname),
      },
      { href: "/settings/users/new", label: "Add user", active: (pathname) => pathname === "/settings/users/new" },
    ],
  },
  {
    id: "organisation",
    label: "Organisation",
    admin: true,
    links: [
      { href: "/settings/organisation/departments", label: "Departments", active: (pathname) => pathname.startsWith("/settings/organisation/departments") },
      { href: "/settings/organisation/designations", label: "Designations", active: (pathname) => pathname.startsWith("/settings/organisation/designations") },
      { href: "/settings/organisation/reporting", label: "Reporting structure", active: (pathname) => pathname.startsWith("/settings/organisation/reporting") },
    ],
  },
  {
    id: "access",
    label: "Access",
    admin: true,
    links: [
      { href: "/settings/access", label: "Access configuration", active: (pathname) => pathname === "/settings/access" },
      { href: "/settings/access/permissions", label: "Permission structure", active: (pathname) => pathname.startsWith("/settings/access/permissions") },
    ],
  },
  {
    id: "application",
    label: "Application",
    links: [
      { href: "/settings/application", label: "General settings", active: (pathname) => pathname === "/settings/application" },
      { href: "/settings/application/history", label: "Configuration history", admin: true, active: (pathname) => pathname.startsWith("/settings/application/history") },
    ],
  },
  {
    id: "account",
    label: "My account",
    links: [
      { href: "/settings?section=account", label: "Account", active: (pathname, section) => pathname === "/settings" && section === "account" },
      { href: "/settings?section=password", label: "Password", active: (pathname, section) => pathname === "/settings" && section === "password" },
      { href: "/settings?section=notifications", label: "Notifications", active: (pathname, section) => pathname === "/settings" && section === "notifications" },
    ],
  },
];

export function SettingsNav({ admin, signedIn }: { admin: boolean; signedIn: boolean }) {
  const pathname = usePathname();
  const section = useSearchParams().get("section");
  if (!signedIn) return null;
  const visible = groups
    .filter((group) => !group.admin || admin)
    .map((group) => ({ ...group, links: group.links.filter((link) => !link.admin || admin) }))
    .filter((group) => group.links.length > 0);

  return (
    <nav aria-label="Settings" className="lg:sticky lg:top-4">
      <div className="grid grid-cols-2 gap-x-8 gap-y-5 sm:grid-cols-3 lg:grid-cols-1 lg:gap-6">
        {visible.map((group) => (
          <div key={group.id}>
            <p className="px-3 text-xs font-medium text-[#8a857c]">{group.label}</p>
            <div className="mt-1.5 space-y-0.5">
              {group.links.map((link) => {
                const active = link.active(pathname, section);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    className={`block rounded-lg px-3 py-2 text-sm transition-colors ${active ? "bg-white font-medium text-[#1c1c1a]" : "text-[#4d4a45] hover:bg-white/80"}`}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </nav>
  );
}
