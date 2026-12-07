"use client";

import { useState } from "react";
import Link from "next/link";
import { loadProjectMaterialHistory, type ProjectMaterialMove } from "@/app/actions/material-history";
import { FoldArrow, ProjectStacks } from "@/components/project-stacks";

export function MaterialProjects() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMoney, setShowMoney] = useState(false);
  const [projects, setProjects] = useState<{ id: string; name: string }[] | null>(null);
  const [rows, setRows] = useState<ProjectMaterialMove[]>([]);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (!next || projects || loading) return;
    setLoading(true);
    setError(null);
    const result = await loadProjectMaterialHistory();
    setLoading(false);
    setProjects(result.projects);
    setRows(result.rows);
    setShowMoney(result.showMoney);
    setError(result.error);
  }

  return (
    <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
      <div className="flex items-center gap-2">
        <h2 className="text-lg font-semibold">Project materials</h2>
        <FoldArrow open={open} label={open ? "Hide projects" : "Show projects"} onClick={() => void toggle()} />
      </div>
      {open ? (
        <div className="mt-2">
          {loading ? <p className="py-4 text-sm text-[#8a857c]">Loading projects…</p> : null}
          {error ? <p className="py-2 text-sm text-[#8a4032]">{error}</p> : null}
          {projects ? (
            <ProjectStacks
              plain
              empty="No projects yet."
              groups={projects.map((project) => {
                const history = rows.filter((row) => row.projectId === project.id);
                return {
                  id: project.id,
                  name: project.name,
                  count: history.length,
                  note: `${history.length} ${history.length === 1 ? "movement" : "movements"}`,
                  href: `/projects/${project.id}?tab=materials`,
                  panel: history.length === 0 ? (
                    <p className="text-sm text-[#8a857c]">No materials have been issued, returned, damaged, or wasted on this project yet.</p>
                  ) : (
                    <ul className="max-h-96 divide-y divide-[#f0ece6] overflow-y-auto rounded-2xl border border-[#e6e1d8] bg-white">
                      {history.map((row) => (
                        <li key={row.id} className="flex items-center gap-3 px-3 py-3">
                          <div className="min-w-0 flex-1">
                            <Link href={`/materials/${row.materialId}`} className="block truncate text-sm font-medium underline-offset-4 hover:underline">
                              {row.name}
                            </Link>
                            <p className="truncate text-xs text-[#8a857c]">{row.kind} · {row.date}</p>
                          </div>
                          <span className="shrink-0 text-sm">{row.quantity}</span>
                          {showMoney ? <span className="shrink-0 text-sm font-medium">{row.amount}</span> : null}
                        </li>
                      ))}
                    </ul>
                  ),
                };
              })}
            />
          ) : null}
        </div>
      ) : (
        <p className="mt-4 text-sm text-[#8a857c]">Open the arrow to see each project, then open a project for the materials used on it.</p>
      )}
    </article>
  );
}
