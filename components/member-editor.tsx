"use client";

import { useState } from "react";
import { assignMemberProject, updateMember } from "@/app/actions/members";

export function MemberAccessForm({
  userId,
  role,
  active,
  self,
}: {
  userId: string;
  role: string;
  active: boolean;
  self: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    // key: redraw from the saved role after a save (React resets a select to its first value).
    <form
      key={`${role}-${active}`}
      className="space-y-4 rounded-[22px] border border-[#e6e1d8] bg-white p-5"
      action={async (formData) => {
        setPending(true);
        const result = await updateMember(formData);
        setPending(false);
        setError(result?.error ?? null);
      }}
    >
      <input type="hidden" name="userId" value={userId} />
      <label className="block text-sm text-[#6f6b64]">
        Role
        <select name="role" defaultValue={role} disabled={self} className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3">
          <option value="admin">Owner / Admin</option>
          <option value="supervisor">Supervisor</option>
          <option value="employee">Employee</option>
          <option value="client_rep">Client representative</option>
        </select>
      </label>
      {self ? <input type="hidden" name="role" value={role} /> : null}
      <label className="flex items-center gap-2 text-sm text-[#6f6b64]">
        <input name="active" type="checkbox" value="on" defaultChecked={active} />
        Active
      </label>
      {error ? <p className="text-sm text-[#8a4032]">{error}</p> : null}
      <button disabled={pending} className="h-11 rounded-full bg-[#1c1c1a] px-5 text-sm text-white disabled:opacity-60">
        {pending ? "Saving..." : "Save access"}
      </button>
    </form>
  );
}

export function MemberProjectForm({ userId, projects }: { userId: string; projects: { id: string; name: string }[] }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <form
      className="mt-4 grid gap-3"
      action={async (formData) => {
        setPending(true);
        const result = await assignMemberProject(formData);
        setPending(false);
        setError(result?.error ?? null);
      }}
    >
      <input type="hidden" name="userId" value={userId} />
      <label className="text-sm text-[#6f6b64]">
        Project
        <select name="projectId" required className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3">
          <option value="">Choose</option>
          {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
        </select>
      </label>
      <label className="text-sm text-[#6f6b64]">
        On this project
        <select name="assignment" defaultValue="employee" className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3">
          <option value="supervisor">Supervisor</option>
          <option value="employee">Employee</option>
          <option value="client_rep">Client representative</option>
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm text-[#6f6b64]"><input name="costs" type="checkbox" /> Can see project costs</label>
      <label className="flex items-center gap-2 text-sm text-[#6f6b64]"><input name="wages" type="checkbox" /> Can see wages</label>
      {error ? <p className="text-sm text-[#8a4032]">{error}</p> : null}
      <button disabled={pending} className="h-11 rounded-full bg-[#1c1c1a] px-5 text-sm text-white disabled:opacity-60">
        {pending ? "Saving..." : "Save project access"}
      </button>
    </form>
  );
}
