"use client";

import Link from "@/components/intent-link";
import { usePathname, useSearchParams } from "next/navigation";
import { signOut } from "@/app/actions/auth";
import {
  BoxIcon,
  MaterialsIcon,
  CalendarIcon,
  ChartIcon,
  CheckIcon,
  FinanceIcon,
  FolderIcon,
  HomeIcon,
  PeopleIcon,
  SettingsIcon,
} from "@/components/icons";

const items = [
  { href: "/", label: "Dashboard", icon: HomeIcon },
  { href: "/projects", label: "Projects", icon: FolderIcon },
  { href: "/tasks", label: "Tasks", icon: CheckIcon },
  { href: "/attendance", label: "Attendance", icon: CalendarIcon },
  { href: "/people", label: "People", icon: PeopleIcon },
  { href: "/materials", label: "Materials", icon: MaterialsIcon },
  { href: "/resources", label: "Resources", icon: BoxIcon },
  { href: "/finance", label: "Finance", icon: FinanceIcon },
  { href: "/reports", label: "Reports", icon: ChartIcon },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
];

function isCurrent(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Sidebar({
  name,
  roleLabel,
  initials,
  signedIn,
  className,
  onNavigate,
}: {
  name: string;
  roleLabel: string;
  initials: string;
  signedIn?: boolean;
  className?: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const projectId = pathname.match(/^\/projects\/([0-9a-f-]{36})$/i)?.[1] ?? null;
  const projectTab = searchParams.get("tab") || "overview";
  const projectLinks = projectId
    ? [
        { href: `/projects/${projectId}`, tab: "overview", label: "Overview" },
        { href: `/projects/${projectId}?tab=tasks`, tab: "tasks", label: "Tasks" },
        { href: `/projects/${projectId}?tab=materials`, tab: "materials", label: "Materials" },
        { href: `/projects/${projectId}?tab=team`, tab: "team", label: "Team" },
        { href: `/projects/${projectId}?tab=files`, tab: "files", label: "Files" },
        { href: `/projects/${projectId}?tab=photos`, tab: "photos", label: "Site photos" },
        { href: `/projects/${projectId}?tab=snags`, tab: "snags", label: "Snags" },
        { href: `/projects/${projectId}?tab=finance`, tab: "finance", label: "Finance" },
      ]
    : [];

  return (
    <aside className={`flex h-full w-[248px] flex-col bg-[#1b1b19] text-[#d9d4cc] ${className ?? ""}`}>
      <div className="px-6 pb-6 pt-7">
        <Link href="/" onClick={onNavigate} className="block">
          <p className="text-[22px] font-semibold tracking-[0.14em] text-white">REGAL 8</p>
          <span className="mt-3 block h-px w-10 bg-[#c4a574]" />
          <p className="mt-3 text-[10px] tracking-[0.22em] text-[#9c978e]">ARCHITECTURE FIRM</p>
        </Link>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3" aria-label="Main">
        {items.map((item) => {
          const Icon = item.icon;
          const current = isCurrent(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={current ? "page" : undefined}
              className={`nav-link flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14px] ${
                current ? "is-current bg-[#322e29] text-[#f6efe4] shadow-[inset_3px_0_0_#c4a574]" : "text-[#bdb8af] hover:bg-[#242421] hover:text-white"
              }`}
            >
              <Icon className="h-[18px] w-[18px]" />
              {item.label}
            </Link>
          );
        })}
        {projectLinks.length > 0 ? (
          <div className="mt-4 border-t border-[#2c2c29] pt-4">
            <p className="px-3 pb-2 text-[10px] tracking-[0.18em] text-[#9c978e]">THIS PROJECT</p>
            {projectLinks.map((item) => {
              const current = projectTab === item.tab;
              return (
                <Link
                  key={item.tab}
                  href={item.href}
                  onClick={() => onNavigate?.()}
                  aria-current={current ? "page" : undefined}
                  className={`nav-link mt-1 flex w-full items-center rounded-xl px-3 py-2 text-left text-[14px] ${
                    current ? "is-current bg-[#322e29] text-[#f6efe4] shadow-[inset_3px_0_0_#c4a574]" : "text-[#bdb8af] hover:bg-[#242421] hover:text-white"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        ) : null}
      </nav>
      <div className="mt-auto flex items-center gap-3 px-4 py-5">
        <span className="grid h-10 w-10 place-items-center rounded-full bg-[#3a3a36] text-xs font-medium text-white">
          {initials}
        </span>
        <div className="min-w-0">
          <span className="block truncate text-sm text-white">{name}</span>
          <span className="block text-xs text-[#9c978e]">{roleLabel}</span>
          {signedIn ? (
            <form
              action={async () => {
                try {
                  const registration = await navigator.serviceWorker?.getRegistration();
                  const subscription = await registration?.pushManager.getSubscription();
                  if (subscription) {
                    await fetch("/api/push/unsubscribe", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ endpoint: subscription.endpoint }),
                    });
                    await subscription.unsubscribe();
                  }
                } catch {
                  // Signing out still continues when this phone has no alert subscription.
                }
                await signOut();
              }}
            >
              <button className="mt-1 text-xs text-[#d9d4cc] underline-offset-4 hover:underline">Sign out</button>
            </form>
          ) : (
            <Link href="/login" onClick={onNavigate} className="mt-1 block text-xs text-[#d9d4cc] underline-offset-4 hover:underline">
              Sign in
            </Link>
          )}
        </div>
      </div>
    </aside>
  );
}
