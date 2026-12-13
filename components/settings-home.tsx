import Link from "@/components/intent-link";
import { FolderIcon, PeopleIcon, SettingsIcon } from "@/components/icons";
import { primaryButton } from "@/components/settings-chrome";

type Row = { href: string; label: string; admin?: boolean; emphasis?: "button" };
type Group = {
  id: string;
  title: string;
  note: string;
  icon: "people" | "folder" | "shield" | "settings" | "user";
  admin?: boolean;
  rows: Row[];
};

const groups: Group[] = [
  {
    id: "accounts",
    title: "User & Accounts",
    note: "Find a person, or invite someone new.",
    icon: "people",
    admin: true,
    rows: [
      { href: "/settings/users", label: "User list" },
      { href: "/settings/users/new", label: "Add user", emphasis: "button" },
    ],
  },
  {
    id: "organisation",
    title: "Organisation",
    note: "Departments, designations, and who reports to whom.",
    icon: "folder",
    admin: true,
    rows: [
      { href: "/settings/organisation/departments", label: "Departments" },
      { href: "/settings/organisation/designations", label: "Designations" },
      { href: "/settings/organisation/reporting", label: "Reporting structure" },
    ],
  },
  {
    id: "access",
    title: "Access & Permissions",
    note: "Store grants for later. Today's sign-in rules stay as they are.",
    icon: "shield",
    admin: true,
    rows: [
      { href: "/settings/access", label: "Access configuration" },
      { href: "/settings/access/permissions", label: "Permission structure" },
    ],
  },
  {
    id: "application",
    title: "Application",
    note: "Studio values and the record of what changed.",
    icon: "settings",
    rows: [
      { href: "/settings/application", label: "General settings" },
      { href: "/settings/application/history", label: "Configuration history", admin: true },
    ],
  },
  {
    id: "account",
    title: "My Account",
    note: "Your sign-in details on this device.",
    icon: "user",
    rows: [
      { href: "/settings?section=account", label: "Account settings" },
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
    <div>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold tracking-[-0.03em]">Settings</h1>
          <p className="mt-1 text-sm leading-6 text-[#6f6b64]">Workspace, people, and your own account.</p>
        </div>
        {admin ? <span className="mt-1 shrink-0 rounded-full border border-[#e4d3b8] bg-[#fbf6ee] px-3 py-1 text-xs text-[#8a6a3b]">Admin</span> : null}
      </div>
      <div className="mt-6 grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        {visible.map((group) => (
          <section key={group.id} className="w-full overflow-hidden rounded-2xl border border-[#e6e1d8] bg-white">
            <div className="flex items-start gap-3 px-4 py-4">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f7f1e6] text-[#a68456]">
                <SectionIcon name={group.icon} />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold leading-5 text-[#1c1c1a]">{group.title}</h2>
                <p className="mt-1 text-xs leading-5 text-[#6f6b64]">{group.note}</p>
              </div>
            </div>
            <div className="border-t border-[#f0ece6]">
              {group.rows.map((row) =>
                row.emphasis === "button" ? (
                  <Link
                    key={row.href}
                    href={row.href}
                    className="block border-b border-[#f0ece6] px-4 py-3 last:border-b-0"
                  >
                    <span className={`${primaryButton} flex w-full items-center justify-center`}>{row.label}</span>
                  </Link>
                ) : (
                  <Link
                    key={row.href}
                    href={row.href}
                    className="flex min-h-12 items-center justify-between gap-3 border-b border-[#f0ece6] px-4 text-sm text-[#1c1c1a] transition-colors last:border-b-0 hover:bg-[#fbf9f6] active:bg-[#f7f1e6] focus-visible:bg-[#fbf9f6] focus-visible:outline-none"
                  >
                    <span className="min-w-0">{row.label}</span>
                    <span aria-hidden="true" className="shrink-0 text-[#c4a574]">›</span>
                  </Link>
                ),
              )}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function SectionIcon({ name }: { name: Group["icon"] }) {
  const className = "h-4 w-4";
  if (name === "people") return <PeopleIcon className={className} />;
  if (name === "folder") return <FolderIcon className={className} />;
  if (name === "settings") return <SettingsIcon className={className} />;
  if (name === "shield") return <ShieldIcon className={className} />;
  return <UserIcon className={className} />;
}

function ShieldIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3.5 19 6.2v5.3c0 4.2-2.8 7.2-7 8.9-4.2-1.7-7-4.7-7-8.9V6.2z" />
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
