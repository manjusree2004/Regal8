"use client";

import Link from "@/components/intent-link";
import { usePathname, useSearchParams } from "next/navigation";

type Match = (pathname: string, section: string | null) => boolean;

const groups: {
  id: string;
  label: string;
  href: string;
  admin?: boolean;
  active: Match;
  links: { href: string; label: string; admin?: boolean; active: Match }[];
}[] = [
  {
    id: "users",
    label: "User management",
    href: "/settings/users",
    admin: true,
    active: (pathname) => pathname.startsWith("/settings/users"),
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
    href: "/settings/organisation/departments",
    admin: true,
    active: (pathname) => pathname.startsWith("/settings/organisation"),
    links: [
      { href: "/settings/organisation/departments", label: "Departments", active: (pathname) => pathname.startsWith("/settings/organisation/departments") },
      { href: "/settings/organisation/designations", label: "Designations", active: (pathname) => pathname.startsWith("/settings/organisation/designations") },
      { href: "/settings/organisation/reporting", label: "Reporting structure", active: (pathname) => pathname.startsWith("/settings/organisation/reporting") },
    ],
  },
  {
    id: "access",
    label: "Access",
    href: "/settings/access",
    admin: true,
    active: (pathname) => pathname.startsWith("/settings/access"),
    links: [
      { href: "/settings/access", label: "Access configuration", active: (pathname) => pathname === "/settings/access" },
      { href: "/settings/access/permissions", label: "Permission structure", active: (pathname) => pathname.startsWith("/settings/access/permissions") },
    ],
  },
  {
    id: "application",
    label: "Application",
    href: "/settings/application",
    active: (pathname) => pathname.startsWith("/settings/application"),
    links: [
      { href: "/settings/application", label: "General settings", active: (pathname) => pathname === "/settings/application" },
      { href: "/settings/application/history", label: "Configuration history", admin: true, active: (pathname) => pathname.startsWith("/settings/application/history") },
    ],
  },
  {
    id: "account",
    label: "My account",
    href: "/settings?section=account",
    active: (pathname, section) => pathname === "/settings" && (section === "account" || section === "password" || section === "notifications"),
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
  const visible = groups.filter((group) => !group.admin || admin);
  const current = visible.find((group) => group.active(pathname, section));
  const links = current?.links.filter((link) => !link.admin || admin) ?? [];

  return (
    <div className="space-y-3">
      <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Settings areas">
        {visible.map((group) => {
          const active = group.active(pathname, section);
          return (
            <Link
              key={group.id}
              href={group.href}
              aria-current={active ? "page" : undefined}
              className={`shrink-0 rounded-full px-3.5 py-2 text-sm transition-colors ${active ? "bg-[#1c1c1a] text-white" : "border border-[#e6e1d8] bg-white text-[#4d4a45] hover:border-[#c4a574]"}`}
            >
              {group.label}
            </Link>
          );
        })}
      </div>
      {links.length > 0 ? (
        <div className="flex gap-5 overflow-x-auto border-b border-[#e6e1d8]" aria-label={current?.label}>
          {links.map((link) => {
            const active = link.active(pathname, section);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`-mb-px shrink-0 border-b-2 pb-2 text-sm transition-colors ${active ? "border-[#1c1c1a] font-medium text-[#1c1c1a]" : "border-transparent text-[#6f6b64] hover:text-[#1c1c1a]"}`}
              >
                {link.label}
              </Link>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
