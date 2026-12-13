export const navigation = [
  { href: "/", label: "Dashboard", hint: "Studio overview" },
  { href: "/projects", label: "Projects", hint: "Jobs, sites, and status" },
  { href: "/tasks", label: "Tasks", hint: "Assigned work and deadlines" },
  { href: "/attendance", label: "Attendance", hint: "Daily site attendance" },
  { href: "/people", label: "People", hint: "Staff accounts and roles" },
  { href: "/materials", label: "Materials", hint: "Studio stock and project usage" },
  { href: "/resources", label: "Resources", hint: "Drawings, documents, and equipment" },
  { href: "/finance", label: "Finance", hint: "Costs and money received" },
  { href: "/reports", label: "Reports", hint: "Summaries from saved records" },
  { href: "/settings", label: "Settings", hint: "Account, people, and studio settings" },
] as const;

export function matchesNavigation(query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  return navigation.filter(
    (item) =>
      item.label.toLowerCase().includes(needle) ||
      item.hint.toLowerCase().includes(needle),
  );
}
