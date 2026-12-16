"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { saveAttendanceDay, submitAttendance } from "@/app/actions/attendance";
import { SaveButton } from "@/components/save-button";
import type { AttendanceWorker } from "@/lib/attendance";
import { dayPay, shiftHours, type WageScope } from "@/lib/crew-pay";
import { money } from "@/lib/format";
import { daysLabel, engagementLabel } from "@/lib/worker-rules";

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "W";
}

// Time set by the face scanner (random movements + face match + site GPS); locked on the sheet.
function FaceMark() {
  return <span title="Set by face check-in. Cannot be edited." className="ml-1.5 inline-flex items-center rounded-full bg-[#e7efe4] px-1.5 py-px align-middle text-[10px] font-medium text-[#3f6b3a]">Face ✓</span>;
}

// Trade, freelance / contract and the days worked on this project, in one quiet line.
function about(worker: AttendanceWorker) {
  return [
    worker.trade && worker.trade !== worker.name ? worker.trade : "Site",
    engagementLabel(worker.engagement),
    worker.daysHere === null ? null : daysLabel(worker.daysHere, worker.agreedDays),
  ].filter(Boolean).join(" · ");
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
  standardHours,
  otMultiplier,
}: {
  projectId: string;
  workDate: string;
  workers: AttendanceWorker[];
  canMark: boolean;
  canSeeWages: boolean;
  currency: string;
  locked: boolean;
  reportId: string | null;
  standardHours: number;
  otMultiplier: number;
}) {
  const router = useRouter();
  const [rows, setRows] = useState(workers);
  const [query, setQuery] = useState("");
  const [tradeFilter, setTradeFilter] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editReason, setEditReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const knownTrades = useMemo(
    () => [...new Set(rows.map((row) => row.trade).filter((value): value is string => Boolean(value)))].sort(),
    [rows],
  );
  const visible = rows.filter((row) => {
    if (tradeFilter && row.trade !== tradeFilter) return false;
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return row.name.toLowerCase().includes(needle) || (row.trade ?? "").toLowerCase().includes(needle);
  });
  const headcount = rows.reduce((sum, row) => sum + row.quantity, 0);
  const workerHours = rows.reduce((sum, row) => {
    const hours = shiftHours(row.timeIn, row.timeOut);
    return hours === null ? sum : sum + hours * row.quantity;
  }, 0);
  const payroll = canSeeWages
    ? rows.reduce((sum, row) => sum + (payOf(row, standardHours, otMultiplier) ?? 0), 0)
    : null;

  function patch(id: string, next: Partial<AttendanceWorker>) {
    setSaved(false);
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...next } : row)));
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

  const disabled = !canMark || saving || (locked && !editReason);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className="text-sm text-[#6f6b64]">
          Trade
          <select value={tradeFilter} onChange={(event) => setTradeFilter(event.target.value)} className="mt-1 h-11 w-full rounded-2xl border border-[#e6e1d8] bg-white px-3">
            <option value="">All trades</option>
            {knownTrades.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label className="text-sm text-[#6f6b64]">
          Search
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search this list"
            className="mt-1 h-11 w-full rounded-full border border-[#e6e1d8] bg-white px-4 text-[#1c1c1a]"
          />
        </label>
      </div>

      <div className={`grid grid-cols-2 gap-2 ${canSeeWages ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
        <Count label="Lines" value={String(rows.length)} />
        <Count label="On site" value={String(headcount)} />
        <Count label="Worker-hours" value={workerHours > 0 ? String(Math.round(workerHours * 100) / 100) : "—"} />
        {payroll !== null ? <Count label="Day pay" value={money(payroll, currency)} /> : null}
      </div>

      {locked ? (
        <label className="block rounded-[22px] border border-[#e6e1d8] bg-white p-4 text-sm text-[#6f6b64]">
          This day is already submitted. An admin can still correct it. Reason for the change
          <input value={editReason} onChange={(event) => setEditReason(event.target.value)} className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]" />
        </label>
      ) : null}
      {error ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">{error}</p> : null}
      {saved ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#2f7d57]">Crew, times, and wages saved for this project and date.</p> : null}

      {visible.length === 0 ? (
        <p className="rounded-[22px] border border-[#e6e1d8] bg-white px-5 py-12 text-sm text-[#8a857c]">
          {rows.length === 0
            ? "No one has checked in on this day. A worker appears here after a face check or an approved manual request."
            : "No line matches that search."}
        </p>
      ) : (
        <>
        <ul className="space-y-3 lg:hidden">
          {visible.map((worker) => {
            const hours = shiftHours(worker.timeIn, worker.timeOut);
            const invalidSpan = Boolean(worker.timeIn && worker.timeOut && hours === null);
            const pay = payOf(worker, standardHours, otMultiplier);
            return (
              <li key={worker.id} className="rounded-[22px] border border-[#e6e1d8] bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#f3ecdf] text-[11px] font-semibold text-[#6d5b3f]">
                      {initials(worker.name)}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{worker.name}</span>
                      <span className="block text-xs text-[#8a857c]">{about(worker)}</span>
                    </span>
                  </div>
                  {canMark ? (
                    <button type="button" disabled={disabled || worker.faceIn || worker.faceOut} title={worker.faceIn || worker.faceOut ? "Face-checked lines can only be removed by an Owner / Admin" : undefined} onClick={() => { setSaved(false); setRows((current) => current.filter((row) => row.id !== worker.id)); }} className="shrink-0 text-sm text-[#6f6b64] underline-offset-4 hover:underline disabled:opacity-50">
                      Remove
                    </button>
                  ) : null}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <label className="text-xs text-[#8a857c]">
                    Qty
                    <input
                      type="number"
                      min={1}
                      max={500}
                      step={1}
                      aria-label={`Quantity for ${worker.name}`}
                      value={worker.quantity}
                      disabled={disabled || worker.faceIn || worker.faceOut}
                      onChange={(event) => {
                        const quantity = Number(event.target.value);
                        if (Number.isInteger(quantity) && quantity >= 1 && quantity <= 500) patch(worker.id, { quantity });
                      }}
                      className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3 text-sm text-[#1c1c1a] disabled:opacity-50"
                    />
                  </label>
                  <p className="text-xs text-[#8a857c]">
                    Hours
                    <span className="mt-1 flex h-11 items-center text-sm text-[#1c1c1a]">
                      {invalidSpan ? <span className="text-[#8a4032]">Out is before in</span> : hours === null ? "—" : Math.round(hours * 100) / 100}
                    </span>
                  </p>
                  <label className="min-w-0 text-xs text-[#8a857c]">
                    In{worker.faceIn ? <FaceMark /> : null}
                    <input type="time" aria-label={`In time for ${worker.name}`} value={worker.timeIn ?? ""} disabled={disabled || worker.faceIn} onChange={(event) => patch(worker.id, { timeIn: event.target.value || null })} className="mt-1 h-11 w-full min-w-0 rounded-xl border border-[#e6e1d8] px-3 text-sm text-[#1c1c1a] disabled:opacity-50" />
                  </label>
                  <label className="min-w-0 text-xs text-[#8a857c]">
                    Out{worker.faceOut ? <FaceMark /> : null}
                    <input type="time" aria-label={`Out time for ${worker.name}`} value={worker.timeOut ?? ""} disabled={disabled || worker.faceOut} onChange={(event) => patch(worker.id, { timeOut: event.target.value || null })} className="mt-1 h-11 w-full min-w-0 rounded-xl border border-[#e6e1d8] px-3 text-sm text-[#1c1c1a] disabled:opacity-50" />
                  </label>
                </div>
                {canSeeWages ? (
                  <div className="mt-3 grid grid-cols-1 gap-3">
                    <label className="text-xs text-[#8a857c]">
                      Wage
                      <select aria-label={`Wage type for ${worker.name}`} value={worker.wageType ?? "daily"} disabled={disabled} onChange={(event) => patch(worker.id, { wageType: event.target.value })} className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-sm disabled:opacity-50">
                        <option value="daily">Daily</option>
                        <option value="hourly">Hourly</option>
                        <option value="fixed">Fixed</option>
                      </select>
                    </label>
                    <label className="text-xs text-[#8a857c]">
                      Rate
                      <input type="number" min={0} step="0.01" aria-label={`Rate for ${worker.name}`} value={worker.wageRate ?? ""} placeholder="0" disabled={disabled} onChange={(event) => patch(worker.id, { wageRate: event.target.value === "" ? null : Number(event.target.value) })} className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3 text-sm text-[#1c1c1a] disabled:opacity-50" />
                    </label>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="text-xs text-[#8a857c]">
                        Applies
                        <select aria-label={`Who the wage covers for ${worker.name}`} value={worker.wageScope} disabled={disabled} onChange={(event) => patch(worker.id, { wageScope: event.target.value as WageScope })} className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-sm disabled:opacity-50">
                          <option value="each">For one</option>
                          <option value="all">For all</option>
                        </select>
                      </label>
                      <p className="text-xs text-[#8a857c]">
                        Day pay
                        <span className="mt-1 flex h-11 items-center text-sm font-medium text-[#1c1c1a]">{pay === null ? "—" : money(pay, currency)}</span>
                      </p>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
        <div className="hidden overflow-x-auto rounded-[22px] border border-[#e6e1d8] bg-white lg:block">
          <table className="w-full min-w-[920px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#e6e1d8] text-xs tracking-[0.08em] text-[#8a857c]">
                <th className="px-2.5 py-3 font-medium">Crew</th>
                <th className="px-2.5 py-3 font-medium">Qty</th>
                <th className="px-2.5 py-3 font-medium">In</th>
                <th className="px-2.5 py-3 font-medium">Out</th>
                <th className="px-2.5 py-3 font-medium">Hours</th>
                {canSeeWages ? <th className="px-2.5 py-3 font-medium">Wage</th> : null}
                {canSeeWages ? <th className="px-2.5 py-3 font-medium">Rate</th> : null}
                {canSeeWages ? <th className="px-2.5 py-3 font-medium">Applies</th> : null}
                {canSeeWages ? <th className="px-2.5 py-3 text-right font-medium">Day pay</th> : null}
                {canMark ? <th className="px-2.5 py-3 font-medium"><span className="sr-only">Remove</span></th> : null}
              </tr>
            </thead>
            <tbody>
              {visible.map((worker) => {
                const hours = shiftHours(worker.timeIn, worker.timeOut);
                const invalidSpan = Boolean(worker.timeIn && worker.timeOut && hours === null);
                const pay = payOf(worker, standardHours, otMultiplier);
                return (
                  <tr key={worker.id} className="border-b border-[#f0ece6] last:border-b-0">
                    <td className="px-2.5 py-3">
                      <div className="flex items-center gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#f3ecdf] text-[11px] font-semibold text-[#6d5b3f]">
                          {initials(worker.name)}
                        </span>
                        <span className="min-w-[9.5rem]">
                          <span className="block font-medium">{worker.name}</span>
                          <span className="block text-xs text-[#8a857c]">{about(worker)}</span>
                        </span>
                      </div>
                    </td>
                    <td className="px-2.5 py-3">
                      <input
                        type="number"
                        min={1}
                        max={500}
                        step={1}
                        aria-label={`Quantity for ${worker.name}`}
                        value={worker.quantity}
                        disabled={disabled || worker.faceIn || worker.faceOut}
                        onChange={(event) => {
                          const quantity = Number(event.target.value);
                          if (Number.isInteger(quantity) && quantity >= 1 && quantity <= 500) patch(worker.id, { quantity });
                        }}
                        className="h-10 w-16 rounded-lg border border-[#e6e1d8] px-3 text-[#1c1c1a] disabled:opacity-50"
                      />
                    </td>
                    <td className="px-2.5 py-3">
                      <input
                        type="time"
                        aria-label={`In time for ${worker.name}`}
                        value={worker.timeIn ?? ""}
                        disabled={disabled || worker.faceIn}
                        onChange={(event) => patch(worker.id, { timeIn: event.target.value || null })}
                        className="h-10 w-[7.5rem] min-w-0 rounded-lg border border-[#e6e1d8] px-3 text-[#1c1c1a] disabled:opacity-50"
                      />
                      {worker.faceIn ? <FaceMark /> : null}
                    </td>
                    <td className="px-2.5 py-3">
                      <input
                        type="time"
                        aria-label={`Out time for ${worker.name}`}
                        value={worker.timeOut ?? ""}
                        disabled={disabled || worker.faceOut}
                        onChange={(event) => patch(worker.id, { timeOut: event.target.value || null })}
                        className="h-10 w-[7.5rem] min-w-0 rounded-lg border border-[#e6e1d8] px-3 text-[#1c1c1a] disabled:opacity-50"
                      />
                      {worker.faceOut ? <FaceMark /> : null}
                    </td>
                    <td className="px-2.5 py-3 text-[#1c1c1a]">
                      {invalidSpan ? <span className="text-[#8a4032]">Out is before in</span> : hours === null ? "—" : Math.round(hours * 100) / 100}
                    </td>
                    {canSeeWages ? (
                      <td className="px-2.5 py-3">
                        <select
                          aria-label={`Wage type for ${worker.name}`}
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
                      <td className="px-2.5 py-3">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          aria-label={`Rate for ${worker.name}`}
                          value={worker.wageRate ?? ""}
                          placeholder="0"
                          disabled={disabled}
                          onChange={(event) => patch(worker.id, { wageRate: event.target.value === "" ? null : Number(event.target.value) })}
                          className="h-10 w-24 rounded-lg border border-[#e6e1d8] px-3 text-[#1c1c1a] disabled:opacity-50"
                        />
                      </td>
                    ) : null}
                    {canSeeWages ? (
                      <td className="px-2.5 py-3">
                        <select
                          aria-label={`Who the wage covers for ${worker.name}`}
                          value={worker.wageScope}
                          disabled={disabled}
                          onChange={(event) => patch(worker.id, { wageScope: event.target.value as WageScope })}
                          className="h-10 rounded-lg border border-[#e6e1d8] bg-white px-2 disabled:opacity-50"
                        >
                          <option value="each">For one</option>
                          <option value="all">For all</option>
                        </select>
                      </td>
                    ) : null}
                    {canSeeWages ? (
                      <td className="px-2.5 py-3 text-right font-medium">{pay === null ? "—" : money(pay, currency)}</td>
                    ) : null}
                    {canMark ? (
                      <td className="px-2.5 py-3">
                        <button type="button" disabled={disabled || worker.faceIn || worker.faceOut} title={worker.faceIn || worker.faceOut ? "Face-checked lines can only be removed by an Owner / Admin" : undefined} onClick={() => { setSaved(false); setRows((current) => current.filter((row) => row.id !== worker.id)); }} className="text-sm text-[#6f6b64] underline-offset-4 hover:underline disabled:opacity-50">
                          Remove
                        </button>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      )}

      {canSeeWages ? (
        <p className="text-sm leading-6 text-[#6f6b64]">
          For one multiplies the wage by the quantity. For all keeps the wage as the total for that line.
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:items-center sm:justify-end">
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
            <button disabled={submitting} className="h-12 w-full rounded-full border border-[#e6e1d8] bg-white px-5 text-sm disabled:opacity-60 sm:w-auto">
              {submitting ? "Submitting..." : "Submit this day"}
            </button>
          </form>
        ) : null}
        {canMark ? (
          <SaveButton
            type="button"
            pending={saving}
            idle="Save attendance"
            disabled={locked && !editReason}
            onClick={save}
            className="h-12 w-full px-6 sm:w-auto"
          />
        ) : null}
      </div>
    </div>
  );
}

function payOf(row: AttendanceWorker, standardHours: number, otMultiplier: number) {
  return dayPay({
    wageType: row.wageType,
    wageRate: row.wageRate,
    timeIn: row.timeIn,
    timeOut: row.timeOut,
    quantity: row.quantity,
    wageScope: row.wageScope,
    standardHours,
    otMultiplier,
  });
}

function toForm(rows: AttendanceWorker[], projectId: string, workDate: string, editReason: string, canSeeWages: boolean) {
  const data = new FormData();
  data.set("projectId", projectId);
  data.set("workDate", workDate);
  if (editReason) data.set("editReason", editReason);
  data.set("marks", JSON.stringify(rows.map((row) => ({
    workerId: row.workerId,
    name: row.name,
    trade: row.trade,
    quantity: row.quantity,
    wageScope: row.wageScope,
    timeIn: row.timeIn,
    timeOut: row.timeOut,
    ...(canSeeWages ? { wageType: row.wageType ?? "daily", wageRate: row.wageRate ?? 0 } : {}),
  }))));
  return data;
}

function Count({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-2xl border border-[#e6e1d8] bg-white px-3 py-3">
      <p className="text-xs text-[#8a857c]">{label}</p>
      <p className="mt-0.5 break-words text-lg font-semibold tracking-[-0.03em] text-[#1c1c1a] sm:text-xl">{value}</p>
    </div>
  );
}
