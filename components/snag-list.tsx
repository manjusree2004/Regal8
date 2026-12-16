"use client";

import { useState } from "react";
import Link from "@/components/intent-link";
import { AdminDelete } from "@/components/admin-delete";
import { StatusPill } from "@/components/status-mark";
import { displayDate } from "@/lib/format";

type Snag = {
  id: string;
  code: string;
  title: string;
  status: string;
  priority: string;
  location: string | null;
  category: string | null;
  target_date: string | null;
};

export function SnagList({
  projectId,
  snags,
  categories,
  canDelete,
}: {
  projectId: string;
  snags: Snag[];
  categories: string[];
  canDelete: boolean;
}) {
  const [category, setCategory] = useState("");
  const shown = category ? snags.filter((snag) => (snag.category ?? "") === category) : snags;

  return (
    <div className="space-y-3">
      <label className="block text-sm text-[#6f6b64]">
        Category
        <select value={category} onChange={(event) => setCategory(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a] sm:max-w-xs">
          <option value="">All categories</option>
          {categories.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </label>
      {shown.length === 0 ? (
        <p className="rounded-[22px] border border-[#e6e1d8] bg-white p-5 text-sm text-[#8a857c]">No snags in this category.</p>
      ) : (
        <ul className="divide-y divide-[#f0ece6] rounded-[22px] border border-[#e6e1d8] bg-white px-5">
          {shown.map((snag) => (
            <li key={snag.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <Link href={`/projects/${projectId}/snags/${snag.id}`} className="font-medium underline-offset-4 hover:underline">{snag.title}</Link>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-[#6f6b64]">
                  <span>{snag.code}</span>
                  <StatusPill status={snag.status} />
                  <span>
                    {snag.category || "No category"}
                    {` · ${snag.priority}`}
                    {snag.location ? ` · ${snag.location}` : ""}
                    {snag.target_date ? ` · Due ${displayDate(snag.target_date)}` : ""}
                  </span>
                </p>
              </div>
              {canDelete ? <AdminDelete id={snag.id} kind="snag" name={snag.title} /> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
