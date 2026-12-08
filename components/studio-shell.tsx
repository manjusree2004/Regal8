"use client";

import Link from "@/components/intent-link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { markNoticeRead } from "@/app/actions/notices";
import { BellIcon, CloseIcon, MenuIcon, SearchIcon } from "@/components/icons";
import { PhoneApp } from "@/components/phone-app";
import { DeviceAlertsBar, DeviceAlertsRow } from "@/components/device-alerts";
import { Sidebar } from "@/components/sidebar";
import { cleanNoticeText } from "@/lib/notice-text";

export type ShellNotice = {
  id: string;
  title: string;
  body: string | null;
  link?: string | null;
};

let noticeAudio: AudioContext | null = null;

function unlockNoticeSound() {
  const Ctx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  noticeAudio = noticeAudio ?? new Ctx();
  void noticeAudio.resume();
}

function playNoticeSound() {
  if (document.visibilityState !== "visible") return;
  navigator.vibrate?.([180, 80, 180]);
  if (!noticeAudio || noticeAudio.state !== "running") return;
  const now = noticeAudio.currentTime;
  [880, 1175].forEach((frequency, index) => {
    const tone = noticeAudio!.createOscillator();
    const level = noticeAudio!.createGain();
    tone.type = "sine";
    tone.frequency.value = frequency;
    const start = now + index * 0.12;
    level.gain.setValueAtTime(0.0001, start);
    level.gain.exponentialRampToValueAtTime(0.07, start + 0.02);
    level.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
    tone.connect(level);
    level.connect(noticeAudio!.destination);
    tone.start(start);
    tone.stop(start + 0.18);
  });
}

function noticeHref(link: string) {
  if (link.startsWith("/") && !link.startsWith("//")) return link;
  try {
    const url = new URL(link);
    return `${url.pathname}${url.search}`;
  } catch {
    return `/${link.replace(/^\/+/, "")}`;
  }
}

function HistoryArrows() {
  return (
    <div className="flex shrink-0 items-center gap-1">
      <button
        type="button"
        aria-label="Back"
        onClick={() => window.history.back()}
        className="grid h-10 w-10 place-items-center rounded-full border border-[#e6e1d8] bg-white text-[#1c1c1a]"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M14.5 6.5 9 12l5.5 5.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <button
        type="button"
        aria-label="Forward"
        onClick={() => window.history.forward()}
        className="grid h-10 w-10 place-items-center rounded-full border border-[#e6e1d8] bg-white text-[#1c1c1a]"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="m9.5 6.5 5.5 5.5-5.5 5.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}

// Tables whose changes refresh open pages (see the "Live pages" effect). Must match
// supabase/migrations/0016_live_pages.sql, which adds them to the realtime publication.
const liveTables = [
  "tasks",
  "task_updates",
  "projects",
  "project_members",
  "attendance",
  "daily_reports",
  "documents",
  "expenses",
  "client_receipts",
  "material_items",
  "material_transactions",
] as const;

export function StudioShell({
  name,
  roleLabel,
  initials,
  signedIn,
  userId,
  notices,
  children,
}: {
  name: string;
  roleLabel: string;
  initials: string;
  signedIn?: boolean;
  userId?: string | null;
  notices: ShellNotice[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const router = useRouter();
  const routerRef = useRef(router);
  useEffect(() => {
    routerRef.current = router;
  }, [router]);
  const [moving, setMoving] = useState(false);
  const [open, setOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [items, setItems] = useState(notices);
  const [toast, setToast] = useState<ShellNotice | null>(null);
  const [today, setToday] = useState("");
  const seen = useRef(new Set(notices.map((notice) => notice.id)));
  const alertsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMoving(false);
  }, [pathname, search]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      const anchor = (event.target as HTMLElement | null)?.closest("a");
      if (!anchor || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const next = new URL(anchor.href, window.location.href);
      if (next.origin !== window.location.origin) return;
      if (next.pathname === window.location.pathname && next.search === window.location.search) return;
      setMoving(true);
    }
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  useEffect(() => {
    setToday(new Intl.DateTimeFormat("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date()));
  }, []);

  useEffect(() => {
    if (!signedIn || !userId) return;
    let active = true;
    let cleanup = () => {};
    // The Supabase browser library is ~255 KB of JavaScript (67 KB over the network) and was
    // loaded before every page could run, only for this bell. Load it after the page is up.
    void import("@/lib/supabase/browser").then(async ({ createBrowserSupabase }) => {
    if (!active) return;
    const supabase = createBrowserSupabase();
    if (!supabase) return;
    // Join the live channel as the signed-in person. Subscribing before the session had loaded
    // joined anonymously, and row-level security (rightly) sends no private notices to an
    // anonymous listener: the bell only updated after a reload. Measured 2026-12-02.
    const { data: sessionData } = await supabase.auth.getSession();
    if (!active) return;
    if (sessionData.session?.access_token) await supabase.realtime.setAuth(sessionData.session.access_token);
    let chain: Promise<void> = Promise.resolve();

    function load(announce: boolean) {
      chain = chain.then(async () => {
        if (!active || !userId) return;
        const { data: rows } = await supabase!
          .from("notifications")
          .select("id, title, body, link")
          .eq("user_id", userId)
          .is("read_at", null)
          .order("created_at", { ascending: false })
          .limit(12);
        if (!active || !rows) return;
        const data = rows.map((notice) => ({ ...notice, title: cleanNoticeText(notice.title), body: cleanNoticeText(notice.body) }));
        const fresh = data.find((notice) => !seen.current.has(notice.id));
        for (const notice of data) seen.current.add(notice.id);
        setItems(data);
        if (announce && fresh) {
          setToast(fresh);
          window.setTimeout(() => setToast((current) => (current?.id === fresh.id ? null : current)), 6000);
        }
      }).catch(() => undefined);
    }

    load(false);
    // New notices arrive through the realtime channel below and the push message from the
    // service worker. A 20-second poll on top of that only added a database read per open tab.
    const onFocus = () => {
      if (document.visibilityState === "visible") load(true);
    };
    document.addEventListener("visibilitychange", onFocus);
    const onPush = (event: MessageEvent) => {
      if (event.data?.type === "REGAL_NOTICE") load(true);
    };
    navigator.serviceWorker?.addEventListener("message", onPush);

    let fallback = 0;
    const channel = supabase
      .channel(`notices-${userId || "self"}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: userId ? `user_id=eq.${userId}` : undefined },
        () => {
          load(true);
        },
      )
      .subscribe((status) => {
        if (!active) return;
        if (status !== "SUBSCRIBED" && status !== "CLOSED") console.warn("[bell] live channel", status);
        if (status === "SUBSCRIBED") {
          // Catch anything that arrived between the first read and the join.
          load(true);
          if (fallback) window.clearInterval(fallback);
          fallback = 0;
        } else if ((status === "CHANNEL_ERROR" || status === "TIMED_OUT") && !fallback) {
          // Live updates unavailable: check once a minute instead of going silent.
          fallback = window.setInterval(() => {
            if (document.visibilityState === "visible") load(true);
          }, 60000);
        }
      });

    cleanup = () => {
      document.removeEventListener("visibilitychange", onFocus);
      navigator.serviceWorker?.removeEventListener("message", onPush);
      if (fallback) window.clearInterval(fallback);
      void supabase.removeChannel(channel);
    };
    });
    return () => {
      active = false;
      cleanup();
    };
  }, [signedIn, userId]);

  // Live pages: when anyone adds or changes a task, project, attendance line, report, document,
  // payment or material, every open screen re-reads its page within about a second. Before
  // this, a task added by one person only appeared for others after they reloaded.
  // A separate channel from the bell, so a table missing from the realtime publication can
  // never break notifications. Row-level security decides which changes each person hears.
  useEffect(() => {
    if (!signedIn || !userId) return;
    let active = true;
    let cleanup = () => {};
    void import("@/lib/supabase/browser").then(async ({ createBrowserSupabase }) => {
      if (!active) return;
      const supabase = createBrowserSupabase();
      if (!supabase) return;
      const { data: sessionData } = await supabase.auth.getSession();
      if (!active) return;
      if (sessionData.session?.access_token) await supabase.realtime.setAuth(sessionData.session.access_token);

      let timer = 0;
      let pending = false;
      const typing = () => {
        const el = document.activeElement as HTMLElement | null;
        return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
      };
      // Never re-read the page under someone who is typing or looking at another tab: wait
      // until they leave the field or come back, then refresh once.
      const flush = () => {
        if (!pending || document.visibilityState !== "visible" || typing()) return;
        pending = false;
        routerRef.current.refresh();
      };
      const schedule = () => {
        pending = true;
        window.clearTimeout(timer);
        timer = window.setTimeout(flush, 800);
      };
      const onFocusOut = () => window.setTimeout(flush, 50);
      document.addEventListener("visibilitychange", flush);
      document.addEventListener("focusout", onFocusOut);

      let channel = supabase.channel(`live-${userId}`);
      for (const table of liveTables) {
        channel = channel.on("postgres_changes", { event: "*", schema: "public", table }, schedule);
      }
      channel.subscribe((status) => {
        if (active && (status === "CHANNEL_ERROR" || status === "TIMED_OUT")) console.warn("[live] channel", status);
      });

      cleanup = () => {
        window.clearTimeout(timer);
        document.removeEventListener("visibilitychange", flush);
        document.removeEventListener("focusout", onFocusOut);
        void supabase.removeChannel(channel);
      };
    });
    return () => {
      active = false;
      cleanup();
    };
  }, [signedIn, userId]);

  useEffect(() => {
    window.addEventListener("pointerdown", unlockNoticeSound);
    return () => window.removeEventListener("pointerdown", unlockNoticeSound);
  }, []);

  useEffect(() => {
    if (!toast) return;
    playNoticeSound();
  }, [toast]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setAlertsOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="min-h-screen bg-transparent text-[#1c1c1a]">
      {moving ? <div className="route-bar fixed inset-x-0 top-0 z-50" /> : null}
      <Sidebar
        name={name}
        roleLabel={roleLabel}
        initials={initials}
        signedIn={signedIn}
        className="fixed bottom-3 left-3 top-3 z-30 hidden overflow-hidden rounded-[28px] shadow-[0_20px_60px_rgba(28,28,26,0.18)] lg:flex print:hidden"
      />
      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            className="absolute inset-0 bg-[#1c1c1a]/40"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
          />
          <Sidebar
            name={name}
            roleLabel={roleLabel}
            initials={initials}
            signedIn={signedIn}
            className="nav-drawer relative z-10 h-full w-[260px] shadow-xl"
            onNavigate={() => setOpen(false)}
          />
        </div>
      ) : null}

      <div className="min-w-0 overflow-x-clip lg:pl-[276px]">
        <div className="sticky top-0 z-20 bg-[#f3f0ea] px-3 pb-1 pt-3 print:hidden md:px-6">
        <header className="studio-bar flex items-center gap-2 rounded-full border border-[#e6e1d8] bg-white px-2 py-2 sm:gap-3 sm:px-3">
          <button
            className="grid h-11 w-11 place-items-center rounded-xl border border-[#e6e1d8] bg-white lg:hidden"
            onClick={() => setOpen((value) => !value)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
          >
            {open ? <CloseIcon className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
          </button>
          <HistoryArrows />
          <form action="/search" className="relative min-w-0 flex-1" onSubmit={() => setOpen(false)}>
            <label className="sr-only" htmlFor="studio-search">
              Search
            </label>
            <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a857c]" />
            <input
              id="studio-search"
              name="q"
              className="h-12 w-full rounded-full border border-[#e6e1d8] bg-white pl-11 pr-4 text-[15px] outline-none placeholder:text-[#a39e95] focus:border-[#c4a574]"
              placeholder="Search projects, tasks, people..."
            />
            <button type="submit" className="sr-only">
              Search
            </button>
          </form>
          <div className="relative" ref={alertsRef}>
            <button
              className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#e6e1d8] bg-white text-[#1c1c1a]"
              aria-label="Notifications"
              aria-expanded={alertsOpen}
              onClick={() => setAlertsOpen((value) => !value)}
            >
              <BellIcon className="h-5 w-5" />
              {items.length > 0 ? (
                <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#8a4032] px-1 text-[11px] font-medium text-white">
                  {items.length > 9 ? "9+" : items.length}
                </span>
              ) : null}
            </button>
            {alertsOpen ? (
              <div className="absolute right-0 top-14 z-30 w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-[#e6e1d8] bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-sm font-semibold">Notifications</h2>
                  <button className="text-sm text-[#6f6b64]" onClick={() => setAlertsOpen(false)}>
                    Close
                  </button>
                </div>
                <DeviceAlertsRow />
                {items.length === 0 ? (
                  <p className="py-6 text-sm leading-6 text-[#6f6b64]">
                    No notifications yet. Alerts appear here after records are saved in the database.
                  </p>
                ) : (
                  <ul className="mt-3 max-h-80 space-y-3 overflow-y-auto">
                    {items.map((notice) => (
                      <li key={notice.id} className="border-t border-[#f0ece6] pt-3 text-sm">
                        {notice.link ? (
                          <Link
                            href={noticeHref(notice.link)}
                            className="font-medium underline-offset-4 hover:underline"
                            onClick={() => {
                              setAlertsOpen(false);
                              setItems((current) => current.filter((item) => item.id !== notice.id));
                              void markNoticeRead(notice.id);
                            }}
                          >
                            {notice.title}
                          </Link>
                        ) : (
                          <p className="font-medium">{notice.title}</p>
                        )}
                        {notice.body ? <p className="mt-1 text-[#6f6b64]">{notice.body}</p> : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}
          </div>
          <p className="hidden shrink-0 text-sm text-[#6f6b64] sm:block">{today}</p>
        </header>
        </div>
        <main className="px-4 pb-28 pt-4 md:px-8 md:pb-10">
          {signedIn ? <DeviceAlertsBar /> : null}
          <div key={`${pathname}?${search}`} className="page-rise">
            {children}
          </div>
        </main>
      </div>
      {toast ? (
        <div className="fixed inset-x-3 bottom-24 z-40 rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 shadow-lg md:left-auto md:right-6 md:w-80">
          <p className="text-sm font-medium">{toast.title}</p>
          {toast.body ? <p className="mt-1 text-sm text-[#6f6b64]">{toast.body}</p> : null}
          {toast.link ? (
            <Link href={noticeHref(toast.link)} className="mt-2 inline-block text-sm underline-offset-4 hover:underline" onClick={() => setToast(null)}>
              Open
            </Link>
          ) : null}
        </div>
      ) : null}
      {signedIn ? <PhoneApp /> : null}
    </div>
  );
}
