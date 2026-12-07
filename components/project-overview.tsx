"use client";

import { useState } from "react";
import { PinIcon } from "@/components/icons";
import { StatusPill } from "@/components/status-mark";
import type { DashboardProject } from "@/lib/dashboard";
import { statusTone } from "@/lib/status-tone";

const tabs = ["Active", "Planning", "Completed"] as const;
const tabStatus: Record<(typeof tabs)[number], string> = {
  Active: "active",
  Planning: "planning",
  Completed: "completed",
};

export function ProjectOverview({ projects }: { projects: DashboardProject[] }) {
  const opening = projects.some((project) => project.status === "active" || project.status === "on_hold")
    ? "Active"
    : projects.some((project) => project.status === "planning")
      ? "Planning"
      : "Completed";
  const [tab, setTab] = useState<(typeof tabs)[number]>(opening);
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
              className={`rounded-full px-3 py-1.5 ${item === tab ? statusTone(tabStatus[item]).solid : "text-[#6f6b64]"}`}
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
              <StatusPill status={project.status} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
