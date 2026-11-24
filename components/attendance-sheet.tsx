"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { saveAttendanceDay, submitAttendance } from "@/app/actions/attendance";
import type { AttendanceWorker } from "@/lib/attendance";
import { money } from "@/lib/format";

const marks = [
  { value: "present", label: "Present" },
  { value: "absent", label: "Absent" },
  { value: "half_day", label: "Half day" },
  { value: "sick_leave", label: "Sick leave" },
  { value: "leave", label: "Leave" },
] as const;

const closed = new Set(["absent", "leave", "sick_leave"]);

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "W";
}

function blankWorker(name: string, trade: string): AttendanceWorker {
  return {
    id: `new-${crypto.randomUUID()}`,
    workerId: null,
    profileId: null,
    code: "",
    name,
    trade: trade || null,
    status: "present",
    timeIn: null,
    timeOut: null,
    regularHours: 8,
    overtimeHours: 0,
    wage: null,
    wageRate: null,
    wageType: "daily",
    remarks: null,
    supervisorNote: null,
  };
}

export function AttendanceSheet({
  projectId,
  workDate,
  workers,
  canMark,
  canSeeWages,
  currency,
  locked,
  reportId,
}: {
  projectId: string;
  workDate: string;
  workers: AttendanceWorker[];
  canMark: boolean;
  canSeeWages: boolean;
  currency: string;
  locked: boolean;
  reportId: string | null;
}) {
  const router = useRouter();
  const [rows, setRows] = useState(workers);
  const [query, setQuery] = useState("");
  const [trade, setTrade] = useState("");
  const [draftName, setDraftName] = useState("");
  const [draftTrade, setDraftTrade] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editReason, setEditReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const trades = useMemo(
    () => [...new Set(rows.map((row) => row.trade).filter((value): value is string => Boolean(value)))].sort(),
    [rows],
  );
  const visible = rows.filter((row) => {
    if (trade && row.trade !== trade) return false;
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return row.name.toLowerCase().includes(needle) || row.code.toLowerCase().includes(needle);
  });
  const counts = {
    total: rows.length,
    present: rows.filter((row) => row.status === "present").length,
    absent: rows.filter((row) => row.status === "absent").length,
    halfDay: rows.filter((row) => row.status === "half_day").length,
    sickLeave: rows.filter((row) => row.status === "sick_leave").length,
  };

  function patch(id: string, next: Partial<AttendanceWorker>) {
    setSaved(false);
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...next } : row)));
  }

  function choose(id: string, status: string) {
    setSaved(false);
    setRows((current) => current.map((row) => {
      if (row.id !== id) return row;
      if (closed.has(status)) return { ...row, status, regularHours: 0, overtimeHours: 0 };
      if (status === "half_day") return { ...row, status, regularHours: row.regularHours && row.regularHours > 0 ? Math.min(row.regularHours, 4) : 4 };
      return { ...row, status, regularHours: row.regularHours && row.regularHours > 0 ? row.regularHours : 8 };
    }));
  }

  function addName() {
    const name = draftName.trim();
    if (!name) {
      setError("Type the worker's name.");
      return;
    }
    if (rows.some((row) => row.name.trim().toLowerCase() === name.toLowerCase())) {
      setError("That name is already on this project.");
      return;
    }
    setError(null);
    setSaved(false);
    setRows((current) => [...current, blankWorker(name, draftTrade.trim())].sort((a, b) => a.name.localeCompare(b.name)));
    setDraftName("");
    setDraftTrade("");
  }

  async function save() {
    setSaving(true);
    setError(null);
    setSaved(false);
    const result = await saveAttendanceDay(toForm(rows, projectId, workDate, editReason, canSeeWages));
    setSaving(false);
    if (result?.error) {
      setError(result.error);
      router.refresh();
      return;
    }
    setSaved(true);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {canMark ? (
        <div className="grid gap-3 rounded-[22px] border border-[#e6e1d8] bg-white p-4 sm:grid-cols-[minmax(0,1fr)_180px_auto] sm:items-end">
          <label className="text-sm text-[#6f6b64]">
            Worker name
            <input
              value={draftName}
              onChange={(event) => setDraftName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addName();
                }
              }}
              placeholder="Type a name. They do not need an account."
              className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]"
            />
          </label>
          <label className="text-sm text-[#6f6b64]">
            Trade
            <input value={draftTrade} onChange={(event) => setDraftTrade(event.target.value)} placeholder="Optional" className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]" />
          </label>
          <button type="button" onClick={addName} className="h-12 rounded-full border border-[#e6e1d8] px-4 text-sm">
            Add name
          </button>
        </div>
      ) : null}

      <div className="grid gap-3 md:grid-cols-[180px_minmax(0,1fr)]">
        <label className="text-sm text-[#6f6b64]">
          Trade
          <select value={trade} onChange={(event) => setTrade(event.target.value)} className="mt-1 h-12 w-full rounded-2xl border border-[#e6e1d8] bg-white px-3">
            <option value="">All trades</option>
            {trades.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label className="text-sm text-[#6f6b64]">
          Search
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search this register"
            className="mt-1 h-12 w-full rounded-full border border-[#e6e1d8] bg-white px-4 text-[#1c1c1a]"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Count label="On register" value={String(counts.total)} tone="plain" />
        <Count label="Present" value={String(counts.present)} tone="green" />
        <Count label="Absent" value={String(counts.absent)} tone="red" />
        <Count label="Half day" value={String(counts.halfDay)} tone="amber" />
        <Count label="Sick leave" value={String(counts.sickLeave)} tone="plain" />
      </div>

      {locked ? (
        <label className="block rounded-[22px] border border-[#e6e1d8] bg-white p-4 text-sm text-[#6f6b64]">
          This day is already submitted. An admin can still correct it. Reason for the change
          <input value={editReason} onChange={(event) => setEditReason(event.target.value)} className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]" />
        </label>
      ) : null}
      {error ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">{error}</p> : null}
      {saved ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#2f7d57]">Attendance, hours, and wages saved for this project and date.</p> : null}

      {visible.length === 0 ? (
        <p className="rounded-[22px] border border-[#e6e1d8] bg-white px-5 py-12 text-sm text-[#8a857c]">
          {rows.length === 0
            ? "No site workers on this project yet. Type a name above. A sign-in account is not required."
            : "No worker matches that search."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-[22px] border border-[#e6e1d8] bg-white">
          <table className="w-full min-w-[880px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#e6e1d8] text-xs tracking-[0.08em] text-[#8a857c]">
                <th className="px-4 py-3 font-medium">Worker</th>
                <th className="px-4 py-3 font-medium">Mark</th>
                <th className="px-4 py-3 font-medium">Hours</th>
                <th className="px-4 py-3 font-medium">Overtime</th>
                {canSeeWages ? <th className="px-4 py-3 font-medium">Wage</th> : null}
                {canSeeWages ? <th className="px-4 py-3 font-medium">Rate</th> : null}
                {canSeeWages ? <th className="px-4 py-3 text-right font-medium">Day pay</th> : null}
              </tr>
            </thead>
            <tbody>
              {visible.map((worker) => {
                const off = closed.has(worker.status ?? "");
                const disabled = !canMark || saving || (locked && !editReason);
                return (
                  <tr key={worker.id} className="border-b border-[#f0ece6] last:border-b-0">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#f3ecdf] text-[11px] font-semibold text-[#6d5b3f]">
                          {initials(worker.name)}
                        </span>
                        <span>
                          <span className="block font-medium">{worker.name}</span>
                          <span className="block text-xs text-[#8a857c]">{worker.trade || "Site"}</span>
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={worker.status ?? ""}
                        disabled={disabled}
                        onChange={(event) => choose(worker.id, event.target.value)}
                        className="h-10 rounded-lg border border-[#e6e1d8] bg-white px-2 disabled:opacity-50"
                      >
                        <option value="" disabled>Choose</option>
                        {marks.map((mark) => <option key={mark.value} value={mark.value}>{mark.label}</option>)}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <Field label="Hours" compact value={worker.regularHours} disabled={disabled || off} onChange={(value) => patch(worker.id, { regularHours: value })} />
                    </td>
                    <td className="px-4 py-3">
                      <Field label="Overtime" compact value={worker.overtimeHours} disabled={disabled || off} onChange={(value) => patch(worker.id, { overtimeHours: value })} />
                    </td>
                    {canSeeWages ? (
                      <td className="px-4 py-3">
                        <select
                          aria-label="Wage type"
                          value={worker.wageType ?? "daily"}
                          disabled={disabled}
                          onChange={(event) => patch(worker.id, { wageType: event.target.value })}
                          className="h-10 rounded-lg border border-[#e6e1d8] bg-white px-2 disabled:opacity-50"
                        >
                          <option value="daily">Daily</option>
                          <option value="hourly">Hourly</option>
                          <option value="fixed">Fixed</option>
                        </select>
                      </td>
                    ) : null}
                    {canSeeWages ? (
                      <td className="px-4 py-3">
                        <Field label="Rate" compact value={worker.wageRate} disabled={disabled} onChange={(value) => patch(worker.id, { wageRate: value })} />
                      </td>
                    ) : null}
                    {canSeeWages ? (
                      <td className="px-4 py-3 text-right font-medium">{worker.wage === null ? "—" : money(worker.wage, currency)}</td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        {canMark && reportId && !locked ? (
          <form
            action={async (formData) => {
              setSubmitting(true);
              setError(null);
              const result = await submitAttendance(formData);
              setSubmitting(false);
              if (result?.error) setError(result.error);
              else router.refresh();
            }}
          >
            <input type="hidden" name="projectId" value={projectId} />
            <input type="hidden" name="workDate" value={workDate} />
            <input type="hidden" name="reportId" value={reportId} />
            <button disabled={submitting} className="h-12 rounded-full border border-[#e6e1d8] bg-white px-5 text-sm disabled:opacity-60">
              {submitting ? "Submitting..." : "Submit this day"}
            </button>
          </form>
        ) : null}
        {canMark ? (
          <button
            type="button"
            onClick={save}
            disabled={saving || (locked && !editReason)}
            className="h-12 rounded-full bg-[#1c1c1a] px-6 text-sm font-medium text-white disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save attendance"}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function toForm(rows: AttendanceWorker[], projectId: string, workDate: string, editReason: string, canSeeWages: boolean) {
  const data = new FormData();
  data.set("projectId", projectId);
  data.set("workDate", workDate);
  if (editReason) data.set("editReason", editReason);
  data.set("marks", JSON.stringify(rows.filter((row) => row.status).map((row) => ({
    workerId: row.workerId,
    name: row.name,
    trade: row.trade,
    status: row.status,
    regularHours: row.regularHours ?? 0,
    overtimeHours: row.overtimeHours ?? 0,
    ...(canSeeWages && row.wageRate !== null ? { wageType: row.wageType ?? "daily", wageRate: row.wageRate } : {}),
  }))));
  return data;
}

function Field({ label, value, disabled, onChange, compact }: { label: string; value: number | null; disabled: boolean; onChange: (value: number | null) => void; compact?: boolean }) {
  return (
    <label className="text-sm text-[#6f6b64]">
      {compact ? <span className="sr-only">{label}</span> : label}
      <input
        type="number"
        min={0}
        step="0.25"
        aria-label={label}
        value={value ?? ""}
        placeholder="—"
        disabled={disabled}
        onChange={(event) => onChange(event.target.value === "" ? null : Number(event.target.value))}
        className={`${compact ? "w-24" : "mt-1 w-full"} h-10 rounded-lg border border-[#e6e1d8] px-3 text-[#1c1c1a] disabled:opacity-50`}
      />
    </label>
  );
}

function Count({ label, value, tone }: { label: string; value: string; tone: "plain" | "green" | "red" | "amber" }) {
  const colour = tone === "green" ? "text-[#2f7d57]" : tone === "red" ? "text-[#9a4336]" : tone === "amber" ? "text-[#9a6b24]" : "text-[#1c1c1a]";
  return (
    <div className="rounded-[22px] border border-[#e6e1d8] bg-white px-4 py-4">
      <p className="text-sm text-[#8a857c]">{label}</p>
      <p className={`mt-1 text-3xl font-semibold tracking-[-0.03em] ${colour}`}>{value}</p>
    </div>
  );
}
