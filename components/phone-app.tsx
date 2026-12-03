"use client";

import { useEffect, useRef, useState } from "react";

type InstallPrompt = Event & { prompt: () => Promise<void> };

const installKey = "regal8-install-hidden";
const alertsKey = "regal8-alerts-later";
const blockedKey = "regal8-blocked-seen";
export const alertsOffKey = "regal8-alerts-off";

function iosDevice() {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function iosSafari() {
  const ua = navigator.userAgent;
  return iosDevice() && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
}

function androidDevice() {
  return /Android/i.test(navigator.userAgent);
}

function standalone() {
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches || Boolean(nav.standalone);
}

function keyBytes(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes;
}

function sameServerKey(existing: PushSubscription, expected: string) {
  const current = existing.options.applicationServerKey;
  if (!current) return true;
  const bytes = new Uint8Array(current);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const encoded = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return encoded === expected;
}

async function prepareWorker() {
  if (!("serviceWorker" in navigator)) return null;
  let registration: ServiceWorkerRegistration;
  try {
    registration = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  } catch {
    registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  }
  await registration.update().catch(() => undefined);
  const incoming = registration.installing || registration.waiting;
  if (incoming) {
    await new Promise<void>((resolve) => {
      const timer = window.setTimeout(resolve, 4000);
      const done = () => {
        window.clearTimeout(timer);
        resolve();
      };
      navigator.serviceWorker.addEventListener("controllerchange", done, { once: true });
      incoming.addEventListener("statechange", () => {
        if (incoming.state === "activated") done();
        if (incoming.state === "installed") registration.waiting?.postMessage({ type: "SKIP_WAITING" });
      });
      registration.waiting?.postMessage({ type: "SKIP_WAITING" });
    });
  }
  return navigator.serviceWorker.ready;
}

async function saveSubscription() {
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!key || !("serviceWorker" in navigator) || !("PushManager" in window)) return false;
  await prepareWorker();
  const registration = await navigator.serviceWorker.ready;
  let existing = await registration.pushManager.getSubscription();
  if (existing && !sameServerKey(existing, key)) {
    await existing.unsubscribe();
    existing = null;
  }
  const subscription = existing ?? await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: keyBytes(key),
  });
  const saved = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(subscription.toJSON()),
  });
  return saved.ok;
}

export async function setDeviceAlerts(enabled: boolean) {
  if (!("serviceWorker" in navigator)) {
    return { ok: false, message: "This browser cannot keep notifications on this phone." };
  }
  if (!enabled) {
    window.localStorage.setItem(alertsOffKey, "1");
    const registration = await navigator.serviceWorker.getRegistration("/");
    const existing = registration ? await registration.pushManager.getSubscription() : null;
    if (existing) {
      await fetch("/api/push/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: existing.endpoint }),
      }).catch(() => undefined);
      await existing.unsubscribe();
    }
    return { ok: true, message: "Notifications are off on this phone." };
  }

  window.localStorage.removeItem(alertsOffKey);
  if (!window.isSecureContext || !("Notification" in window) || !("PushManager" in window)) {
    return { ok: false, message: "Notifications need the https address. On iPhone, open REGAL 8 from the home screen." };
  }
  const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (permission !== "granted") {
    return {
      ok: false,
      message: permission === "denied"
        ? "Notifications are blocked in the phone settings. Allow banners for REGAL 8, then turn this on again."
        : "Notifications stay off until you allow them.",
    };
  }
  const saved = await saveSubscription();
  return saved
    ? { ok: true, message: "Notifications are on for this phone." }
    : { ok: false, message: "Notifications were allowed, but this phone could not be registered. Stay signed in and try again." };
}

export function PhoneApp() {
  const [ios, setIos] = useState(false);
  const [safari, setSafari] = useState(false);
  const [android, setAndroid] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [install, setInstall] = useState<InstallPrompt | null>(null);
  const [showInstall, setShowInstall] = useState(false);
  const [showAlerts, setShowAlerts] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [secure, setSecure] = useState(true);
  const [onPhone, setOnPhone] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  const visible = showInstall || showAlerts || blocked || Boolean(message);

  // The panel floats over the bottom of the page. While it is open, give the page the same
  // space at the bottom so the last buttons (such as a task's Update) can be scrolled above
  // it instead of sitting underneath it.
  useEffect(() => {
    const panel = panelRef.current;
    if (!visible || !panel) return;
    const body = document.body;
    const before = body.style.paddingBottom;
    const fit = () => {
      body.style.paddingBottom = `${panel.offsetHeight + 24}px`;
    };
    fit();
    const watcher = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    watcher?.observe(panel);
    return () => {
      watcher?.disconnect();
      body.style.paddingBottom = before;
    };
  }, [visible]);

  useEffect(() => {
    const onIos = iosDevice();
    const onAndroid = androidDevice();
    const home = standalone();
    const phone = onIos || onAndroid || window.matchMedia("(max-width: 900px)").matches;
    const securePage = window.isSecureContext;
    setIos(onIos);
    setSafari(iosSafari());
    setAndroid(onAndroid);
    setInstalled(home);
    setSecure(securePage);
    setOnPhone(phone);

    const installHidden = window.localStorage.getItem(installKey) === "1";
    const alertsLater = window.sessionStorage.getItem(alertsKey) === "1";
    const permission = "Notification" in window ? Notification.permission : "denied";
    const alertsOff = window.localStorage.getItem(alertsOffKey) === "1";
    const canPrompt = securePage && (!onIos || home);
    setShowInstall(phone && !home && !installHidden);
    setShowAlerts(canPrompt && permission === "default" && !alertsLater && !alertsOff);
    const blockedSeen = window.localStorage.getItem(blockedKey) === "1";
    setBlocked(canPrompt && permission === "denied" && !alertsLater && !alertsOff && !blockedSeen);
    void prepareWorker()
      .then(() => (permission === "granted" && !alertsOff ? saveSubscription() : false))
      .then((saved) => {
        if (phone && permission === "granted" && !alertsOff && saved === false) {
          setMessage("Notifications were allowed, but this phone could not be registered. Stay signed in and reload once.");
        }
      })
      .catch(() => undefined);

    function onPrompt(event: Event) {
      event.preventDefault();
      setInstall(event as InstallPrompt);
      if (!home && window.localStorage.getItem(installKey) !== "1") setShowInstall(true);
    }
    window.addEventListener("beforeinstallprompt", onPrompt);
    let reloading = false;
    function onController() {
      if (reloading || window.sessionStorage.getItem("regal8-reloaded") === "1") return;
      reloading = true;
      window.sessionStorage.setItem("regal8-reloaded", "1");
      window.location.reload();
    }
    navigator.serviceWorker?.addEventListener("controllerchange", onController);
    const clearReload = window.setTimeout(() => window.sessionStorage.removeItem("regal8-reloaded"), 8000);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      navigator.serviceWorker?.removeEventListener("controllerchange", onController);
      window.clearTimeout(clearReload);
    };
  }, []);

  function hideInstall() {
    window.localStorage.setItem(installKey, "1");
    setShowInstall(false);
    setInstall(null);
  }

  function hideAlerts() {
    window.sessionStorage.setItem(alertsKey, "1");
    if (blocked) window.localStorage.setItem(blockedKey, "1");
    setShowAlerts(false);
    setBlocked(false);
  }

  async function enableAlerts() {
    hideAlerts();
    try {
      if (!window.isSecureContext || !("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
        setMessage("Notifications need the https address. On iPhone, add REGAL 8 to the home screen first.");
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setBlocked(permission === "denied");
        setMessage(permission === "denied"
          ? "Notifications are blocked. In the phone settings, allow banners and sound for REGAL 8, then open the app again."
          : "Notifications stay off until you allow them.");
        return;
      }
      const saved = await saveSubscription();
      setMessage(saved
        ? "This phone will show task and payment alerts, with sound, even when REGAL 8 is closed."
        : "Notifications were allowed, but this phone could not be registered. Stay signed in and reload once.");
    } catch {
      setMessage("Notifications need the https address. On iPhone, add REGAL 8 to the home screen first.");
    }
  }

  if (!visible) return null;

  return (
    <section ref={panelRef} className="fixed inset-x-3 bottom-3 z-30 rounded-[22px] border border-[#e6e1d8] bg-white p-4 shadow-lg print:hidden md:left-auto md:right-6 md:w-[22rem]">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-sm font-semibold">{onPhone ? "REGAL 8 on this phone" : "REGAL 8 notifications"}</h2>
        <button
          type="button"
          className="text-sm text-[#6f6b64]"
          onClick={() => {
            if (showInstall) hideInstall();
            if (showAlerts || blocked) hideAlerts();
            setMessage(null);
          }}
        >
          Close
        </button>
      </div>
      {!secure ? (
        <p className="mt-2 text-sm leading-6 text-[#6f6b64]">
          The site works on this address. The home-screen icon and notifications need the https address.
        </p>
      ) : null}
      {showInstall ? (
        <div className="mt-2 text-sm leading-6 text-[#6f6b64]">
          {ios && safari ? (
            <p>Tap Share, then Add to Home Screen, then Add. Open REGAL 8 from that icon and allow notifications. Lock-screen alerts, with sound, only arrive from the home-screen app.</p>
          ) : null}
          {ios && !safari ? (
            <p>This page works in this browser. On iPhone, the home-screen icon can only be added from Safari: open this same address there, tap Share, then Add to Home Screen.</p>
          ) : null}
          {android ? (
            <p>In Chrome, tap the menu, then Install app or Add to Home screen. The icon opens REGAL 8 like an app. The site also stays in the browser.</p>
          ) : null}
          {!ios && !android ? (
            <p>Install REGAL 8 from the browser menu, or use the button below. It then opens from the home screen or the app list.</p>
          ) : null}
        </div>
      ) : null}
      {showInstall && install && !installed ? (
        <button
          type="button"
          className="mt-3 h-11 w-full rounded-full bg-[#1c1c1a] text-sm text-white"
          onClick={async () => {
            await install.prompt();
            hideInstall();
          }}
        >
          Install
        </button>
      ) : null}
      {showAlerts ? (
        <>
          <p className="mt-3 text-sm leading-6 text-[#6f6b64]">Allow notifications so a task or payment request pops up with a sound, even when REGAL 8 is closed.</p>
          <button type="button" className="mt-3 h-11 w-full rounded-full bg-[#2f7d57] text-sm text-white" onClick={() => void enableAlerts()}>
            Allow notifications
          </button>
        </>
      ) : null}
      {blocked ? (
        <p className="mt-3 text-sm leading-6 text-[#6f6b64]">
          {onPhone
            ? "Notifications are blocked. In the phone settings, allow banners and sound for REGAL 8, then open the app again."
            : "Notifications are blocked in this browser. Click the lock icon next to the address, allow notifications, then reload."}
        </p>
      ) : null}
      {message ? <p className="mt-2 text-sm leading-6 text-[#6f6b64]">{message}</p> : null}
    </section>
  );
}
