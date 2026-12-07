"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function ModuleBar({ title, note, children }: { title: string; note: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 rounded-[28px] border border-white/80 bg-white/75 p-5 shadow-[0_16px_40px_rgba(28,28,26,0.06)] backdrop-blur">
      <div>
        <h1 className="text-[32px] font-semibold tracking-[-0.03em]">{title}</h1>
        <p className="mt-1 max-w-xl text-sm leading-6 text-[#6f6b64]">{note}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export function ActionMenu({ label, items }: { label: string; items: { href: string; label: string }[] }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (!open) return;

    function position() {
      const rect = buttonRef.current?.getBoundingClientRect();
      const menu = menuRef.current;
      if (!rect || !menu) return;
      const width = menu.offsetWidth;
      const height = menu.offsetHeight;
      const gap = 8;
      const margin = 12;
      const spaceBelow = window.innerHeight - rect.bottom - gap - margin;
      const top = spaceBelow >= height || rect.top < height + gap
        ? rect.bottom + gap
        : Math.max(margin, rect.top - height - gap);
      const left = Math.min(Math.max(margin, rect.right - width), window.innerWidth - width - margin);
      setPlace({ top, left });
    }

    position();
    function closeFromPointer(event: PointerEvent) {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    }
    function closeFromKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    window.addEventListener("pointerdown", closeFromPointer);
    window.addEventListener("keydown", closeFromKey);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("pointerdown", closeFromPointer);
      window.removeEventListener("keydown", closeFromKey);
    };
  }, [open, items.length]);

  if (items.length === 0) return null;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((value) => !value)}
        className="h-11 rounded-full border border-[#e6e1d8] bg-white px-4 text-sm shadow-sm"
      >
        {label}
      </button>
      {open
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              className="studio-pop min-w-52 rounded-2xl border border-[#e6e1d8] bg-white p-1 shadow-[0_16px_40px_rgba(28,28,26,0.16)]"
              style={{
                position: "fixed",
                zIndex: 80,
                width: "max-content",
                minWidth: 208,
                top: place?.top ?? 0,
                left: place?.left ?? 0,
                visibility: place ? "visible" : "hidden",
              }}
            >
              {items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className="block rounded-xl px-3 py-2.5 text-sm hover:bg-[#f6f1e8]"
                >
                  {item.label}
                </Link>
              ))}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

export function RecordSelect({ value }: { value: string }) {
  const router = useRouter();

  return (
    <label className="text-xs text-[#6f6b64]">
      Record
      <select
        value={value}
        aria-label="Record"
        onChange={(event) => {
          const next = event.target.value;
          if (next === "new") {
            router.push("/materials/new");
            return;
          }
          if (next === "suppliers") {
            router.push("/materials/suppliers");
            return;
          }
          if (next === "use") {
            router.push("/materials/consumption");
            return;
          }
          const params = new URLSearchParams(window.location.search);
          if (next) params.set("record", next);
          else params.delete("record");
          const query = params.toString();
          router.push(query ? `/materials?${query}` : "/materials");
        }}
        className="mt-1 block h-11 min-w-44 rounded-full border border-[#e6e1d8] bg-white px-3 text-sm text-[#1c1c1a] shadow-sm"
      >
        <option value="">Choose what to record</option>
        <option value="receive">Receive stock</option>
        <option value="issue">Issue to a project</option>
        <option value="return">Return from a project</option>
        <option value="loss">Damage or waste</option>
        <option value="adjust">Adjust stock</option>
        <option value="new">Add material</option>
        <option value="suppliers">Suppliers</option>
        <option value="use">Project use</option>
      </select>
    </label>
  );
}

export function JumpSelect({
  label,
  param,
  value,
  path,
  options,
}: {
  label: string;
  param: string;
  value: string;
  path: string;
  options: { value: string; label: string }[];
}) {
  const router = useRouter();

  return (
    <label className="inline-flex h-11 items-center gap-2 text-xs text-[#6f6b64]">
      <span className="shrink-0">{label}</span>
      <select
        value={value}
        aria-label={label}
        onChange={(event) => {
          const params = new URLSearchParams(window.location.search);
          if (event.target.value) params.set(param, event.target.value);
          else params.delete(param);
          const query = params.toString();
          router.push(query ? `${path}?${query}` : path);
        }}
        className="h-11 min-w-40 rounded-full border border-[#e6e1d8] bg-white px-3 text-sm text-[#1c1c1a] shadow-sm"
      >
        {options.map((option) => (
          <option key={option.value || "all"} value={option.value}>{option.label}</option>
        ))}
      </select>
    </label>
  );
}
