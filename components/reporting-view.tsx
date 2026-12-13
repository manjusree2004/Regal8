"use client";

import { useMemo, useState } from "react";
import Link from "@/components/intent-link";
import { SettingsRecords } from "@/components/settings-records";
import { primaryButton, quietButton } from "@/components/settings-chrome";

type Person = {
  id: string;
  name: string;
  designation: string;
  department: string;
  managerId: string | null;
  managerName: string;
};

const field = "mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]";

export function ReportingView({
  people,
  saveAction,
}: {
  people: Person[];
  saveAction: (formData: FormData) => void | Promise<void>;
}) {
  const [mode, setMode] = useState<"chart" | "table">("chart");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [employeeId, setEmployeeId] = useState("");
  const [zoom, setZoom] = useState(1);
  const byManager = useMemo(() => {
    const map = new Map<string, Person[]>();
    for (const person of people) {
      const key = person.managerId && people.some((item) => item.id === person.managerId) ? person.managerId : "";
      const list = map.get(key) ?? [];
      list.push(person);
      map.set(key, list);
    }
    return map;
  }, [people]);
  const roots = byManager.get("") ?? [];
  const [open, setOpen] = useState<Set<string>>(() => new Set(people.filter((person) => (byManager.get(person.id) ?? []).length > 0).map((person) => person.id)));
  const needle = query.trim().toLowerCase();

  function visible(person: Person): boolean {
    if (!needle) return true;
    const hay = `${person.name} ${person.designation} ${person.department}`.toLowerCase();
    if (hay.includes(needle)) return true;
    return (byManager.get(person.id) ?? []).some(visible);
  }

  function toggle(id: string) {
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function choose(person: Person) {
    setSelectedId(person.id);
    setEmployeeId(person.id);
  }

  return (
    <div className="mt-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex w-full rounded-full border border-[#e6e1d8] bg-white p-1 sm:w-auto">
          <ModeButton active={mode === "chart"} onClick={() => setMode("chart")}>Hierarchy</ModeButton>
          <ModeButton active={mode === "table"} onClick={() => setMode("table")}>Table</ModeButton>
        </div>
        <button type="button" className={`${primaryButton} w-full sm:w-auto`} onClick={() => setShowForm((openForm) => !openForm)}>
          {showForm ? "Close" : "Set reporting line"}
        </button>
      </div>

      {showForm ? (
        <form action={saveAction} className="mt-4 grid gap-4 rounded-2xl border border-[#e6e1d8] bg-white p-4 sm:grid-cols-2">
          <label className="block text-sm text-[#6f6b64]">
            Employee
            <select name="userId" required value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} className={field}>
              <option value="">Choose</option>
              {people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>
          <label className="block text-sm text-[#6f6b64]">
            Reports to
            <select name="reportsTo" defaultValue="" className={field}>
              <option value="">No manager</option>
              {people.filter((person) => person.id !== employeeId).map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>
          <div className="sm:col-span-2">
            <button className={primaryButton}>Save reporting line</button>
          </div>
        </form>
      ) : null}

      {mode === "table" ? (
        <div className="mt-4">
          <SettingsRecords
            columns={["Employee", "Designation", "Department", "Reports to"]}
            empty="No people are visible to this account."
            rows={people.map((person) => ({
              key: person.id,
              href: `/settings/users/${person.id}`,
              title: person.name,
              subtitle: detail(person) || undefined,
              details: [
                { label: "Department", value: blank(person.department) },
                { label: "Reports to", value: blank(person.managerName) },
              ],
              cells: [person.name, blank(person.designation), blank(person.department), blank(person.managerName)],
            }))}
          />
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-stretch">
          <aside className="flex max-h-[640px] w-full min-w-0 flex-col rounded-2xl border border-[#e6e1d8] bg-white lg:w-[300px] lg:shrink-0">
            <div className="border-b border-[#f0ece6] px-4 py-3">
              <h2 className="text-sm font-semibold">Organisation tree</h2>
              <label className="mt-3 block">
                <span className="sr-only">Search people</span>
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search name, department, or designation"
                  className="h-11 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-sm text-[#1c1c1a] outline-none focus:border-[#c4a574]"
                />
              </label>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
              {roots.filter(visible).length === 0 ? (
                <p className="px-2 py-6 text-sm text-[#6f6b64]">{people.length === 0 ? "No people are visible to this account." : "No one matches this search."}</p>
              ) : (
                <ul>
                  {roots.filter(visible).map((person) => (
                    <TreeRow key={person.id} person={person} depth={0} byManager={byManager} open={open} needle={needle} selectedId={selectedId} visible={visible} onToggle={toggle} onChoose={choose} />
                  ))}
                </ul>
              )}
            </div>
          </aside>

          <section className="min-w-0 flex-1 rounded-2xl border border-[#e6e1d8] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f0ece6] px-4 py-3">
              <h2 className="text-sm font-semibold">Organisation hierarchy</h2>
              <div className="flex items-center gap-1">
                <button type="button" className={`${quietButton} h-9 px-3`} onClick={() => setZoom((value) => Math.max(0.7, Number((value - 0.1).toFixed(2))))} aria-label="Zoom out">−</button>
                <span className="w-12 text-center text-xs text-[#6f6b64]">{Math.round(zoom * 100)}%</span>
                <button type="button" className={`${quietButton} h-9 px-3`} onClick={() => setZoom((value) => Math.min(1.3, Number((value + 0.1).toFixed(2))))} aria-label="Zoom in">+</button>
              </div>
            </div>
            <div className="overflow-auto p-4">
              {roots.length === 0 ? (
                <p className="py-10 text-sm text-[#6f6b64]">No people are visible to this account.</p>
              ) : (
                <div style={{ transform: `scale(${zoom})`, transformOrigin: "top center" }}>
                  <OrgChart nodes={roots.filter(visible)} byManager={byManager} selectedId={selectedId} onChoose={choose} visible={visible} depth={0} />
                </div>
              )}
            </div>
            <p className="border-t border-[#f0ece6] px-4 py-3 text-xs leading-5 text-[#8a857c]">Lines are only the reporting links already saved. Someone with no manager stays at the top.</p>
          </section>
        </div>
      )}
      <OrgStyles />
    </div>
  );
}

function ModeButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`h-9 flex-1 rounded-full px-4 text-sm sm:flex-none ${active ? "bg-[#1c1c1a] text-white" : "text-[#4d4a45]"}`}>
      {children}
    </button>
  );
}

function TreeRow({
  person,
  depth,
  byManager,
  open,
  needle,
  selectedId,
  visible,
  onToggle,
  onChoose,
}: {
  person: Person;
  depth: number;
  byManager: Map<string, Person[]>;
  open: Set<string>;
  needle: string;
  selectedId: string | null;
  visible: (person: Person) => boolean;
  onToggle: (id: string) => void;
  onChoose: (person: Person) => void;
}) {
  if (depth > 12 || !visible(person)) return null;
  const children = (byManager.get(person.id) ?? []).filter(visible);
  const expanded = needle ? true : open.has(person.id);
  const meta = detail(person);
  return (
    <li>
      <div className={`flex min-h-11 items-center gap-1 rounded-xl pr-2 ${selectedId === person.id ? "bg-[#f7f1e6]" : "hover:bg-[#fbf9f6]"}`} style={{ paddingLeft: 8 + depth * 16 }}>
        {children.length > 0 ? (
          <button type="button" aria-expanded={expanded} aria-label={expanded ? `Collapse ${person.name}` : `Expand ${person.name}`} onClick={() => onToggle(person.id)} className="grid h-7 w-7 shrink-0 place-items-center text-[#a68456]">
            <span aria-hidden="true" className={`inline-block transition-transform ${expanded ? "rotate-90" : ""}`}>›</span>
          </button>
        ) : (
          <span className="grid h-7 w-7 shrink-0 place-items-center text-[#d9c7a6]" aria-hidden="true">·</span>
        )}
        <button type="button" onClick={() => onChoose(person)} className="min-w-0 flex-1 py-1.5 text-left">
          <span className="block truncate text-sm text-[#1c1c1a]">{person.name}</span>
          {meta ? <span className="block truncate text-xs text-[#6f6b64]">{meta}</span> : null}
        </button>
      </div>
      {expanded && children.length > 0 ? (
        <ul>
          {children.map((child) => (
            <TreeRow key={child.id} person={child} depth={depth + 1} byManager={byManager} open={open} needle={needle} selectedId={selectedId} visible={visible} onToggle={onToggle} onChoose={onChoose} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function OrgChart({
  nodes,
  byManager,
  selectedId,
  onChoose,
  visible,
  depth,
}: {
  nodes: Person[];
  byManager: Map<string, Person[]>;
  selectedId: string | null;
  onChoose: (person: Person) => void;
  visible: (person: Person) => boolean;
  depth: number;
}) {
  if (depth > 12 || nodes.length === 0) return null;
  return (
    <ul className={depth === 0 ? "org-chart" : undefined}>
      {nodes.map((person) => {
        const children = (byManager.get(person.id) ?? []).filter(visible);
        const meta = detail(person);
        return (
          <li key={person.id}>
            <button
              type="button"
              onClick={() => onChoose(person)}
              className={`w-[168px] rounded-2xl border bg-white px-3 py-3 text-center shadow-[0_1px_2px_rgba(28,28,26,0.04)] ${selectedId === person.id ? "border-[#c4a574]" : "border-[#e6e1d8]"}`}
            >
              <span className="block truncate text-sm font-medium text-[#1c1c1a]">{person.name}</span>
              <span className="mt-1 block truncate text-xs text-[#6f6b64]">{meta || "No designation yet"}</span>
            </button>
            {children.length > 0 ? <OrgChart nodes={children} byManager={byManager} selectedId={selectedId} onChoose={onChoose} visible={visible} depth={depth + 1} /> : null}
          </li>
        );
      })}
    </ul>
  );
}

function OrgStyles() {
  return (
    <style>{`
      .org-chart, .org-chart ul {
        display: flex;
        justify-content: center;
        position: relative;
        list-style: none;
        margin: 0;
        padding: 28px 0 0;
      }
      .org-chart { padding-top: 0; min-width: min-content; }
      .org-chart li {
        display: flex;
        flex-direction: column;
        align-items: center;
        position: relative;
        list-style: none;
        padding: 28px 10px 0;
      }
      .org-chart > li { padding-top: 0; }
      .org-chart li::before, .org-chart li::after {
        content: "";
        position: absolute;
        top: 0;
        width: 50%;
        height: 28px;
        border-top: 1px solid #d9c7a6;
      }
      .org-chart li::before { right: 50%; }
      .org-chart li::after { left: 50%; border-left: 1px solid #d9c7a6; }
      .org-chart > li::before, .org-chart > li::after { display: none; }
      .org-chart li:only-child::before, .org-chart li:only-child::after { display: none; }
      .org-chart li:only-child { padding-top: 0; }
      .org-chart li:first-child::before, .org-chart li:last-child::after { border: 0 none; }
      .org-chart li:last-child::before { border-right: 1px solid #d9c7a6; }
      .org-chart ul::before {
        content: "";
        position: absolute;
        top: 0;
        left: 50%;
        height: 28px;
        border-left: 1px solid #d9c7a6;
      }
    `}</style>
  );
}

function detail(person: Person) {
  return [person.designation, person.department].filter((part) => part && part !== "—").join(" · ");
}

function blank(value: string) {
  return value && value !== "—" ? value : "—";
}
