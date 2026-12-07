"use client";

import { useEffect, useState } from "react";
import { alertsOffKey, setDeviceAlerts } from "@/components/phone-app";

export function NotificationSwitch() {
  const [on, setOn] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    const allowed = "Notification" in window && Notification.permission === "granted";
    const off = window.localStorage.getItem(alertsOffKey) === "1";
    setOn(allowed && !off);
    setReady(true);
  }, []);

  async function toggle() {
    if (busy) return;
    const next = !on;
    setBusy(true);
    setNote(null);
    const result = await setDeviceAlerts(next);
    setOn(result.ok ? next : on);
    setNote(result.message);
    setBusy(false);
  }

  return (
    <div className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">Notifications</h2>
          <p className="mt-1 text-sm leading-6 text-[#6f6b64]">Task and payment alerts on this phone.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Notifications"
          disabled={!ready || busy}
          onClick={() => void toggle()}
          className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-60 ${on ? "bg-[#1c1c1a]" : "bg-[#e6e1d8]"}`}
        >
          <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow-sm transition ${on ? "left-5" : "left-0.5"}`} />
        </button>
      </div>
      <p className="mt-3 text-sm text-[#6f6b64]">{busy ? "Saving..." : on ? "On" : "Off"}</p>
      {note ? <p className="mt-2 text-sm leading-6 text-[#6f6b64]">{note}</p> : null}
    </div>
  );
}
