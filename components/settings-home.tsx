import Link from "@/components/intent-link";
import { PeopleIcon, SettingsIcon } from "@/components/icons";

type Row = { href: string; label: string; admin?: boolean };
type Group = {
  id: string;
  title: string;
  note: string;
  icon: "people" | "shield" | "settings" | "user";
  admin?: boolean;
  rows: Row[];
};

const groups: Group[] = [
  {
    id: "organisation",
    title: "Users & Organisation",
    note: "Manage people, departments and reporting relationships.",
    icon: "people",
    admin: true,
    rows: [
      { href: "/settings/users", label: "User management" },
      { href: "/settings/organisation/departments", label: "Departments" },
      { href: "/settings/organisation/designations", label: "Designations" },
      { href: "/settings/organisation/reporting", label: "Reporting structure" },
    ],
  },
  {
    id: "access",
    title: "Access & Permissions",
    note: "Control what users can view and manage.",
    icon: "shield",
    admin: true,
    rows: [
      { href: "/settings/access", label: "Access configuration" },
      { href: "/settings/access/permissions", label: "Permission structure" },
    ],
  },
  {
    id: "application",
    title: "Application Settings",
    note: "Manage application-level preferences and records.",
    icon: "settings",
    rows: [
      { href: "/settings/application", label: "General settings" },
      { href: "/settings/application/history", label: "Configuration history", admin: true },
    ],
  },
  {
    id: "account",
    title: "My Account",
    note: "Your personal account and sign-in preferences.",
    icon: "user",
    rows: [
      { href: "/settings?section=account", label: "Account details" },
      { href: "/settings?section=password", label: "Password" },
      { href: "/settings?section=notifications", label: "Notifications" },
    ],
  },
];

export function SettingsHome({ admin }: { admin: boolean }) {
  const visible = groups
    .filter((group) => !group.admin || admin)
    .map((group) => ({ ...group, rows: group.rows.filter((row) => !row.admin || admin) }))
    .filter((group) => group.rows.length > 0);

  return (
    <div className="max-w-3xl">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Settings</h1>
          <p className="mt-2 text-sm leading-6 text-[#6f6b64]">Manage your workspace and application preferences.</p>
        </div>
        {admin ? (
          <span className="mt-1 shrink-0 rounded-full border border-[#e4d3b8] bg-[#fbf6ee] px-3 py-1 text-xs text-[#8a6a3b]">Admin</span>
        ) : null}
      </div>
      <div className="mt-8 space-y-5">
        {visible.map((group) => (
          <section key={group.id} className="overflow-hidden rounded-2xl border border-[#e6e1d8] bg-white/90 shadow-[0_1px_2px_rgba(28,28,26,0.04)]">
            <div className="flex items-start gap-3 px-5 py-5">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f7f1e6] text-[#a68456]">
                <SectionIcon name={group.icon} />
              </span>
              <div>
                <h2 className="text-base font-semibold tracking-[-0.01em]">{group.title}</h2>
                <p className="mt-1 text-sm leading-6 text-[#6f6b64]">{group.note}</p>
              </div>
            </div>
            <div className="border-t border-[#f0ece6]">
              {group.rows.map((row) => (
                <Link
                  key={row.href}
                  href={row.href}
                  className="flex items-center justify-between gap-4 border-b border-[#f0ece6] px-5 py-4 text-sm text-[#1c1c1a] transition-colors last:border-b-0 hover:bg-[#fbf9f6]"
                >
                  <span>{row.label}</span>
                  <Chevron />
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function SectionIcon({ name }: { name: Group["icon"] }) {
  const className = "h-[18px] w-[18px]";
  if (name === "people") return <PeopleIcon className={className} />;
  if (name === "settings") return <SettingsIcon className={className} />;
  if (name === "shield") return <ShieldIcon className={className} />;
  return <UserIcon className={className} />;
}

function ShieldIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3.5 19 6.2v5.3c0 4.2-2.8 7.2-7 8.9-4.2-1.7-7-4.7-7-8.9V6.2z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

function UserIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="9" r="3" />
      <path d="M6.5 19c.8-2.6 2.8-4 5.5-4s4.7 1.4 5.5 4" />
    </svg>
  );
}

function Chevron() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-[#c4a574]" aria-hidden="true">
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}
