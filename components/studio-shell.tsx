"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BellIcon, CloseIcon, MenuIcon, SearchIcon } from "@/components/icons";
import { Sidebar } from "@/components/sidebar";
import { createBrowserSupabase } from "@/lib/supabase/browser";

export type ShellNotice = {
  id: string;
  title: string;
  body: string | null;
  link?: string | null;
};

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

export function StudioShell({
  name,
  roleLabel,
  initials,
  signedIn,
  notices,
  children,
}: {
  name: string;
  roleLabel: string;
  initials: string;
  signedIn?: boolean;
  notices: ShellNotice[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [moving, setMoving] = useState(false);
  const [open, setOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [items, setItems] = useState(notices);
  const [today, setToday] = useState("");
  const alertsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMoving(false);
  }, [pathname]);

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
    if (!signedIn) return;
    const supabase = createBrowserSupabase();
    if (!supabase) return;
    let active = true;
    void supabase
      .from("notifications")
      .select("id, title, body, link")
      .is("read_at", null)
      .order("created_at", { ascending: false })
      .limit(12)
      .then(({ data }) => {
        if (active && data) setItems(data);
      });
    return () => {
      active = false;
    };
  }, [signedIn]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setAlertsOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="min-h-screen bg-[#f3f0ea] text-[#1c1c1a]">
      {moving ? <div className="fixed inset-x-0 top-0 z-50 h-1 animate-pulse bg-[#2f7d57]" /> : null}
      <Sidebar
        name={name}
        roleLabel={roleLabel}
        initials={initials}
        signedIn={signedIn}
        className="fixed inset-y-0 left-0 z-30 hidden lg:flex print:hidden"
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
            className="relative z-10 h-full w-[260px] shadow-xl"
            onNavigate={() => setOpen(false)}
          />
        </div>
      ) : null}

      <div className="lg:pl-[248px]">
        <header className="sticky top-0 z-20 flex items-center gap-3 bg-[#f3f0ea]/95 px-4 py-4 backdrop-blur print:hidden md:px-8">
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
              className="h-12 w-full rounded-full border border-[#e6e1d8] bg-white pl-11 pr-4 text-[15px] outline-none placeholder:text-[#a39e95] focus:border-[#1c1c1a]"
              placeholder="Search projects, tasks, people..."
            />
            <button type="submit" className="sr-only">
              Search
            </button>
          </form>
          <div className="relative" ref={alertsRef}>
            <button
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#e6e1d8] bg-white text-[#1c1c1a]"
              aria-label="Notifications"
              aria-expanded={alertsOpen}
              onClick={() => setAlertsOpen((value) => !value)}
            >
              <BellIcon className="h-5 w-5" />
            </button>
            {alertsOpen ? (
              <div className="absolute right-0 top-14 z-30 w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-[#e6e1d8] bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-sm font-semibold">Notifications</h2>
                  <button className="text-sm text-[#6f6b64]" onClick={() => setAlertsOpen(false)}>
                    Close
                  </button>
                </div>
                {items.length === 0 ? (
                  <p className="py-6 text-sm leading-6 text-[#6f6b64]">
                    No notifications yet. Alerts appear here after records are saved in the database.
                  </p>
                ) : (
                  <ul className="mt-3 max-h-80 space-y-3 overflow-y-auto">
                    {items.map((notice) => (
                      <li key={notice.id} className="border-t border-[#f0ece6] pt-3 text-sm">
                        {notice.link ? (
                          <Link href={notice.link} className="font-medium underline-offset-4 hover:underline" onClick={() => setAlertsOpen(false)}>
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
        <main className="px-4 pb-10 md:px-8">{children}</main>
      </div>
    </div>
  );
}
