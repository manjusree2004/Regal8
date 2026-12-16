import Link from "@/components/intent-link";
import type { ReactNode } from "react";

const tabs = [
  { id: "overview", label: "Overview" },
  { id: "tasks", label: "Tasks" },
  { id: "materials", label: "Materials" },
  { id: "team", label: "Team" },
  { id: "files", label: "Files" },
  { id: "permits", label: "Permits" },
  { id: "photos", label: "Site photos" },
  { id: "snags", label: "Snags" },
  { id: "finance", label: "Finance" },
] as const;

export function ProjectTabs({
  projectId,
  tab,
  children,
}: {
  projectId: string;
  tab: string;
  children: ReactNode;
}) {
  const current = tabs.some((item) => item.id === tab) ? tab : "overview";

  return (
    <div className="space-y-5">
      <nav className="flex flex-wrap gap-2" aria-label="This project">
        {tabs.map((item) => (
          <Link
            key={item.id}
            href={item.id === "overview" ? `/projects/${projectId}` : `/projects/${projectId}?tab=${item.id}`}
            aria-current={current === item.id ? "page" : undefined}
            className={`rounded-full px-4 py-2 text-sm ${
              current === item.id ? "bg-[#1c1c1a] text-white" : "border border-[#e6e1d8] bg-white text-[#6f6b64]"
            }`}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
