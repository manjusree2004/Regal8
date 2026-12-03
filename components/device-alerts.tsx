"use client";

import { useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { alertsOffKey, setDeviceAlerts } from "@/components/phone-app";

// One place that says whether this device gets notifications, and lets the person switch
// them on: a one-time message on the home page while they are off (Turn on or Dismiss,
// never shown again after either), and a switch in the bell menu that is always there.

type DeviceState = "loading" | "on" | "off" | "blocked" | "needs-home" | "needs-safari" | "unsupported";

const dismissedKey = "regal8-alerts-message-dismissed";
const changed = "regal8-alerts-changed";

function iosDevice() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function phoneDevice() {
  return iosDevice() || /Android/i.test(navigator.userAgent);
}

function readState(): DeviceState {
  const nav = navigator as Navigator & { standalone?: boolean };
  const home = window.matchMedia("(display-mode: standalone)").matches || Boolean(nav.standalone);
  if (iosDevice() && !home) {
    // iPhone only delivers web notifications to the home-screen app, and only Safari can add it.
    return /CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent) ? "needs-safari" : "needs-home";
  }
  if (!window.isSecureContext || !("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
    return "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission === "granted" && window.localStorage.getItem(alertsOffKey) !== "1") return "on";
  return "off";
}

function snapshot() {
  const dismissed = window.localStorage.getItem(dismissedKey) === "1";
  return `${readState()}|${dismissed ? "dismissed" : "show"}`;
}

function subscribe(onChange: () => void) {
  // Re-check when the person comes back from the phone or browser settings.
  window.addEventListener(changed, onChange);
  window.addEventListener("focus", onChange);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    window.removeEventListener(changed, onChange);
    window.removeEventListener("focus", onChange);
    document.removeEventListener("visibilitychange", onChange);
  };
}

function useDeviceAlerts() {
  const value = useSyncExternalStore(subscribe, snapshot, () => "loading|show");
  const [state, timing] = value.split("|") as [DeviceState, string];
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function turn(on: boolean) {
    if (busy) return;
    setBusy(true);
    setNote(null);
    // setDeviceAlerts asks for permission before anything else is awaited, so the browser
    // still sees it as part of this tap (Safari refuses the request otherwise).
    const result = await setDeviceAlerts(on);
    setNote(result.message);
    setBusy(false);
    window.dispatchEvent(new Event(changed));
  }

  function dismiss() {
    window.localStorage.setItem(dismissedKey, "1");
    setNote(null);
    window.dispatchEvent(new Event(changed));
  }

  return { state, dismissed: timing === "dismissed", busy, note, setNote, turn, dismiss };
}

function blockedText() {
  return phoneDevice()
    ? "Notifications are blocked for REGAL 8. Allow them in the phone settings (Notifications, then REGAL 8 or the browser), then come back here."
    : "Notifications are blocked in this browser. Click the lock icon next to the address, set Notifications to Allow, then reload the page.";
}

export function DeviceAlertsBar() {
  const pathname = usePathname();
  const { state, dismissed, busy, note, setNote, turn, dismiss } = useDeviceAlerts();
  if (pathname !== "/") return null;

  if (note && state === "on") {
    return (
      <div className="mb-4 flex items-start justify-between gap-3 rounded-2xl border border-[#cfe3d6] bg-[#eef6f1] px-4 py-3 text-sm text-[#1f5a3d] print:hidden">
        <p>{note}</p>
        <button
          type="button"
          className="shrink-0 text-[#1f5a3d] underline-offset-4 hover:underline"
          onClick={() => {
            setNote(null);
            dismiss();
          }}
        >
          Close
        </button>
      </div>
    );
  }
  if (state === "loading" || state === "on" || state === "unsupported" || dismissed) return null;

  return (
    <div className="mb-4 rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm print:hidden">
      <p className="font-medium text-[#1c1c1a]">Notifications are off on this device</p>
      <p className="mt-1 leading-6 text-[#6f6b64]">
        {state === "off" ? "Turn them on to get a pop-up with sound when a task or payment request is sent to you, even when REGAL 8 is closed." : null}
        {state === "blocked" ? blockedText() : null}
        {state === "needs-home" ? "On iPhone, notifications only work from the home-screen app. Tap Share, then Add to Home Screen, then open REGAL 8 from that icon and turn notifications on there." : null}
        {state === "needs-safari" ? "On iPhone, open this address in Safari, tap Share, then Add to Home Screen. Open REGAL 8 from that icon and turn notifications on there." : null}
      </p>
      {note ? <p className="mt-2 leading-6 text-[#8a4032]">{note}</p> : null}
      <p className="mt-2 text-xs text-[#8a857c]">You can change this later from the bell at the top.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {state === "off" ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void turn(true)}
            className="h-10 rounded-full bg-[#2f7d57] px-5 text-sm text-white disabled:opacity-60"
          >
            {busy ? "Turning on..." : "Turn on notifications"}
          </button>
        ) : null}
        <button type="button" onClick={dismiss} className="h-10 rounded-full border border-[#e6e1d8] px-5 text-sm text-[#6f6b64]">
          Dismiss
        </button>
      </div>
    </div>
  );
}

export function DeviceAlertsRow() {
  const { state, busy, note, turn } = useDeviceAlerts();
  if (state === "loading" || state === "unsupported") return null;
  const on = state === "on";
  const canSwitch = state === "on" || state === "off";

  return (
    <div className="mt-3 rounded-xl bg-[#f7f4ee] px-3 py-2 text-sm">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[#1c1c1a]">Pop-ups on this device</span>
        {canSwitch ? (
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label="Notifications on this device"
            disabled={busy}
            onClick={() => void turn(!on)}
            className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-60 ${on ? "bg-[#2f7d57]" : "bg-[#d9d3c8]"}`}
          >
            <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow-sm transition ${on ? "left-5" : "left-0.5"}`} />
          </button>
        ) : (
          <span className="text-[#8a4032]">Off</span>
        )}
      </div>
      {state === "blocked" ? <p className="mt-1 leading-5 text-[#6f6b64]">{blockedText()}</p> : null}
      {state === "needs-home" || state === "needs-safari" ? (
        <p className="mt-1 leading-5 text-[#6f6b64]">On iPhone, add REGAL 8 to the Home Screen from Safari first, then turn this on in that app.</p>
      ) : null}
      {note ? <p className="mt-1 leading-5 text-[#6f6b64]">{note}</p> : null}
    </div>
  );
}
