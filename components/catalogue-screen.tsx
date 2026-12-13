"use client";

import { useMemo, useState } from "react";
import Link from "@/components/intent-link";
import { SettingsRecords } from "@/components/settings-records";
import {
  AccountStatus,
  SettingsBanner,
  SettingsCheck,
  SettingsCrumb,
  SettingsField,
  SettingsHeading,
  primaryButton,
  quietButton,
} from "@/components/settings-chrome";
import { settingsNotice } from "@/lib/settings-notice";

type Row = { id: string; name: string; active: boolean };

export function CatalogueScreen({
  title,
  note,
  crumb,
  path,
  action,
  rows,
  editing,
  adding,
  notice,
  error,
}: {
  title: string;
  note: string;
  crumb: string;
  path: string;
  action: (formData: FormData) => Promise<void>;
  rows: Row[];
  editing: Row | null;
  adding?: boolean;
  notice?: string;
  error?: string;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (status === "active" && !row.active) return false;
      if (status === "inactive" && row.active) return false;
      return !needle || row.name.toLowerCase().includes(needle);
    });
  }, [query, rows, status]);
  const showForm = Boolean(editing) || Boolean(adding);
  const singular = crumb.toLowerCase().replace(/s$/, "");

  return (
    <section>
      <SettingsCrumb items={[{ href: "/settings", label: "Settings" }, { label: crumb }]} />
      <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <SettingsHeading title={title} note={note} />
        {showForm ? null : (
          <Link href={`${path}?add=1`} className={`${primaryButton} inline-flex w-full shrink-0 items-center justify-center sm:w-auto`}>
            Add {singular}
          </Link>
        )}
      </div>
      <SettingsBanner notice={settingsNotice(notice)} error={error} />
      {showForm ? (
        <form action={action} className="mt-4 w-full max-w-2xl space-y-4 rounded-2xl border border-[#e6e1d8] bg-white p-4">
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
          <SettingsField label="Name" name="name" required defaultValue={editing?.name ?? ""} />
          <SettingsCheck name="active" label="Active" defaultChecked={editing ? editing.active : true} />
          <div className="flex flex-wrap gap-2">
            <button className={primaryButton}>{editing ? "Save changes" : `Add ${singular}`}</button>
            <Link href={path} className={`${quietButton} inline-flex items-center`}>Cancel</Link>
          </div>
        </form>
      ) : null}
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        <label className="w-full text-sm text-[#6f6b64] sm:min-w-[12rem] sm:flex-1">
          Search
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Search ${crumb.toLowerCase()}`} className="mt-2 h-11 w-full rounded-full border border-[#e6e1d8] bg-white px-4 text-[#1c1c1a] outline-none focus:border-[#c4a574]" />
        </label>
        <label className="w-full text-sm text-[#6f6b64] sm:w-40">
          Status
          <select value={status} onChange={(event) => setStatus(event.target.value)} className="mt-2 h-11 w-full rounded-full border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]">
            <option value="all">All</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </label>
      </div>
      <div className="mt-4">
        <SettingsRecords
          columns={["Name", "Status", ""]}
          empty={rows.length === 0 ? `No ${crumb.toLowerCase()} yet.` : "Nothing matches this search."}
          rows={visible.map((row) => ({
            key: row.id,
            title: row.name,
            status: <AccountStatus active={row.active} />,
            details: [],
            actions: (
              <>
                <Link href={`${path}?edit=${row.id}`} className="text-sm underline-offset-4 hover:underline">Edit</Link>
                <form action={action}>
                  <input type="hidden" name="id" value={row.id} />
                  <input type="hidden" name="name" value={row.name} />
                  {row.active ? null : <input type="hidden" name="active" value="on" />}
                  <button className="text-sm text-[#6f6b64] underline-offset-4 hover:text-[#1c1c1a] hover:underline">{row.active ? "Deactivate" : "Activate"}</button>
                </form>
              </>
            ),
            cells: [
              row.name,
              <AccountStatus key={`${row.id}-status`} active={row.active} />,
              <span key={`${row.id}-actions`} className="flex items-center justify-end gap-3">
                <Link href={`${path}?edit=${row.id}`} className="text-sm underline-offset-4 hover:underline">Edit</Link>
                <form action={action}>
                  <input type="hidden" name="id" value={row.id} />
                  <input type="hidden" name="name" value={row.name} />
                  {row.active ? null : <input type="hidden" name="active" value="on" />}
                  <button className="text-sm text-[#6f6b64] underline-offset-4 hover:text-[#1c1c1a] hover:underline">{row.active ? "Deactivate" : "Activate"}</button>
                </form>
              </span>,
            ],
          }))}
        />
      </div>
    </section>
  );
}
