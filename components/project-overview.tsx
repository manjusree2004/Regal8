"use client";

import { useState } from "react";
import { PinIcon } from "@/components/icons";
import type { DashboardProject } from "@/lib/dashboard";

const tabs = ["Active", "Planning", "Completed"] as const;

const pills: Record<DashboardProject["status"], string> = {
  active: "bg-[#e7f6ee] text-[#2f7d57]",
  planning: "bg-[#f3ead7] text-[#8a6232]",
  on_hold: "bg-[#f3ead7] text-[#8a6232]",
  completed: "bg-[#eceae4] text-[#4d4a45]",
  archived: "bg-[#eceae4] text-[#4d4a45]",
};

const labels: Record<DashboardProject["status"], string> = {
  active: "Active",
  planning: "Planning",
  on_hold: "On hold",
  completed: "Completed",
  archived: "Archived",
};

export function ProjectOverview({ projects }: { projects: DashboardProject[] }) {
  const [tab, setTab] = useState<(typeof tabs)[number]>("Active");
  const visible = projects.filter((project) => {
    if (tab === "Active") return project.status === "active" || project.status === "on_hold";
    if (tab === "Planning") return project.status === "planning";
    return project.status === "completed" || project.status === "archived";
  });

  return (
    <section className="rounded-[22px] border border-[#e6e1d8] bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Projects Overview</h2>
        <div className="flex rounded-full bg-[#f3f0ea] p-1 text-sm">
          {tabs.map((item) => (
            <button
              key={item}
              onClick={() => setTab(item)}
              className={`rounded-full px-3 py-1.5 ${item === tab ? "bg-[#1c1c1a] text-white" : "text-[#6f6b64]"}`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>
      {visible.length === 0 ? (
        <p className="py-16 text-center text-sm text-[#8a857c]">
          No {tab.toLowerCase()} projects yet. Records appear here after they are saved in the database.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-[#f0ece6]">
          {visible.map((project) => (
            <li key={project.id} className="flex items-center gap-4 py-4">
              <span className="h-14 w-16 shrink-0 rounded-xl bg-[#ece7df]" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{project.name}</span>
                <span className="mt-1 flex items-center gap-1 text-sm text-[#8a857c]">
                  <PinIcon className="h-3.5 w-3.5" />
                  {project.location || "Location not set"}
                </span>
              </span>
              <span className="hidden w-40 items-center gap-3 md:flex">
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#ece7df]">
                  <span
                    className="block h-full rounded-full bg-[#2a2a28]"
                    style={{ width: `${project.progress ?? 0}%` }}
                  />
                </span>
                <span className="w-10 text-sm text-[#6f6b64]">
                  {project.progress === null ? "—" : `${project.progress}%`}
                </span>
              </span>
              <span className={`rounded-full px-3 py-1 text-xs ${pills[project.status]}`}>
                {labels[project.status]}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
