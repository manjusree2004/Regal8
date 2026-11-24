"use client";

import { useMemo, useState } from "react";

export type TaskPerson = { id: string; name: string; projectIds: string[] };
export type TaskProject = { id: string; name: string; code: string };

export function TaskFields({
  projects,
  people,
  projectId = "",
  assigneeId = "",
  deadline = "",
}: {
  projects: TaskProject[];
  people: TaskPerson[];
  projectId?: string;
  assigneeId?: string;
  deadline?: string;
}) {
  const [project, setProject] = useState(projectId);
  const [assignee, setAssignee] = useState(assigneeId);
  const visible = useMemo(
    () => people.filter((person) => !project || person.projectIds.includes(project)),
    [people, project],
  );

  return (
    <>
      <label className="block text-sm text-[#6f6b64]">
        Project
        <select
          name="projectId"
          required
          value={project}
          onChange={(event) => {
            const next = event.target.value;
            setProject(next);
            if (assignee && !people.some((person) => person.id === assignee && person.projectIds.includes(next))) {
              setAssignee("");
            }
          }}
          className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]"
        >
          <option value="">Choose a project</option>
          {projects.map((item) => (
            <option key={item.id} value={item.id}>
              {item.code ? `${item.code} · ` : ""}{item.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm text-[#6f6b64]">
        Assigned to
        <select
          name="assigneeId"
          value={assignee}
          onChange={(event) => setAssignee(event.target.value)}
          className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]"
        >
          <option value="">Unassigned</option>
          {visible.map((person) => (
            <option key={person.id} value={person.id}>{person.name}</option>
          ))}
        </select>
      </label>
      <label className="block text-sm text-[#6f6b64]">
        Deadline
        <input name="deadline" type="date" required defaultValue={deadline} className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]" />
      </label>
    </>
  );
}
