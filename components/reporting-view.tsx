"use client";

import { useState } from "react";
import Link from "@/components/intent-link";
import { SettingsRecords } from "@/components/settings-records";

type Person = {
  id: string;
  name: string;
  designation: string;
  department: string;
  managerId: string | null;
  managerName: string;
};

export function ReportingView({ people }: { people: Person[] }) {
  const [mode, setMode] = useState<"table" | "tree">("table");
  const byManager = new Map<string, Person[]>();
  for (const person of people) {
    const key = person.managerId && people.some((item) => item.id === person.managerId) ? person.managerId : "";
    const list = byManager.get(key) ?? [];
    list.push(person);
    byManager.set(key, list);
  }

  return (
    <div className="mt-4">
      <div className="mb-3 flex gap-2">
        <button type="button" onClick={() => setMode("table")} className={`rounded-full px-3 py-1.5 text-sm ${mode === "table" ? "bg-[#1c1c1a] text-white" : "border border-[#e6e1d8] bg-white"}`}>Table</button>
        <button type="button" onClick={() => setMode("tree")} className={`rounded-full px-3 py-1.5 text-sm ${mode === "tree" ? "bg-[#1c1c1a] text-white" : "border border-[#e6e1d8] bg-white"}`}>Hierarchy</button>
      </div>
      {mode === "table" ? (
        <SettingsRecords
          columns={["Employee", "Designation", "Department", "Reports to"]}
          empty="No people are visible to this account."
          rows={people.map((person) => ({
            key: person.id,
            href: `/settings/users/${person.id}`,
            title: person.name,
            subtitle: person.designation,
            details: [
              { label: "Department", value: person.department },
              { label: "Reports to", value: person.managerName },
            ],
            cells: [person.name, person.designation, person.department, person.managerName],
          }))}
        />
      ) : (
        <div className="rounded-2xl border border-[#e6e1d8] bg-white p-4">
          {(byManager.get("") ?? []).length === 0 ? <p className="text-sm text-[#6f6b64]">No people are visible to this account.</p> : <Tree nodes={byManager.get("") ?? []} byManager={byManager} depth={0} />}
        </div>
      )}
    </div>
  );
}

function Tree({ nodes, byManager, depth }: { nodes: Person[]; byManager: Map<string, Person[]>; depth: number }) {
  if (depth > 12) return null;
  return (
    <ul className={depth === 0 ? "space-y-2" : "mt-2 space-y-2 border-l border-[#e6e1d8] pl-4"}>
      {nodes.map((person) => (
        <li key={person.id}>
          <Link href={`/settings/users/${person.id}`} className="text-sm font-medium underline-offset-4 hover:underline">{person.name}</Link>
          <p className="text-xs text-[#6f6b64]">{person.designation} · {person.department}</p>
          <Tree nodes={byManager.get(person.id) ?? []} byManager={byManager} depth={depth + 1} />
        </li>
      ))}
    </ul>
  );
}
