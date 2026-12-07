"use client";

import { useEffect, useState } from "react";

// Sites often have a weak signal. Two things go wrong there without this:
// 1. React clears a form after every save attempt, so when the connection drops mid-save the
//    person loses everything they typed. When a save fails to reach the studio, the clearing
//    of that form is cancelled, so the entries stay on screen for a second try.
// 2. Nobody can tell a slow save from a lost one. A short message says what happened.
// 3. On a slow line a save takes many seconds and people tap Save again; every tap used to
//    send another save, so one expense was recorded three times. While a form's save is on its
//    way, further submits of that form are ignored and its buttons are dimmed.
// Saves that reach the studio and succeed are not touched.
let keepUntil = 0;
let lastForm: HTMLFormElement | null = null;

// A form that saves to the studio (a React action), not a plain search form that opens a page.
function savesData(form: HTMLFormElement) {
  const action = form.getAttribute("action") ?? "";
  return action.startsWith("javascript:") || form.method.toLowerCase() === "post";
}

function isSave(init?: RequestInit) {
  if (!init?.headers) return false;
  try {
    return new Headers(init.headers).has("next-action");
  } catch {
    return false;
  }
}

export function WeakSignal() {
  const [offline, setOffline] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const original = window.fetch;
    const failed = (wasOffline: boolean) => {
      keepUntil = Date.now() + 4000;
      setNotice(
        wasOffline
          ? "No signal, so nothing was sent. Your entries are still here: tap Save again when the signal is back."
          : "The signal dropped while saving, so it may not have gone through. Your entries are still here: check the list before you tap Save again.",
      );
    };
    window.fetch = async (input, init) => {
      if (!isSave(init)) return original(input, init);
      const wasOffline = !navigator.onLine;
      const form = lastForm;
      lastForm = null;
      if (form) form.dataset.sending = "1";
      try {
        const response = await original(input, init);
        if (response.status >= 500) failed(false);
        return response;
      } catch (error) {
        failed(wasOffline);
        throw error;
      } finally {
        if (form) {
          delete form.dataset.sending;
          delete form.dataset.saving;
        }
      }
    };
    const onSubmit = (event: Event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement) || !savesData(form)) return;
      if (form.dataset.saving) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      form.dataset.saving = "1";
      lastForm = form;
      // A submit that never turns into a save (a form error, a check that stops it) frees the form.
      window.setTimeout(() => {
        if (!form.dataset.sending) delete form.dataset.saving;
        if (lastForm === form) lastForm = null;
      }, 3000);
    };
    const onReset = (event: Event) => {
      if (Date.now() < keepUntil) {
        event.preventDefault();
        keepUntil = 0;
      }
    };
    const sync = () => setOffline(!navigator.onLine);
    document.addEventListener("reset", onReset, true);
    document.addEventListener("submit", onSubmit, true);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    sync();
    return () => {
      window.fetch = original;
      document.removeEventListener("reset", onReset, true);
      document.removeEventListener("submit", onSubmit, true);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 12000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  if (!offline && !notice) return null;
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-3 top-3 z-[90] mx-auto flex max-w-md flex-col gap-2">
      {offline ? (
        <p className="rounded-2xl bg-[#8a4032] px-4 py-3 text-sm leading-5 text-white shadow-lg">
          No signal on this device. You can keep reading this page; saving needs a connection.
        </p>
      ) : null}
      {notice ? (
        <p className="pointer-events-auto flex items-start gap-3 rounded-2xl bg-[#1c1c1a] px-4 py-3 text-sm leading-5 text-white shadow-lg">
          <span className="min-w-0 flex-1">{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="shrink-0 text-[#c4a574]" aria-label="Close">
            OK
          </button>
        </p>
      ) : null}
    </div>
  );
}
