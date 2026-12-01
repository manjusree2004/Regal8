"use client";

import { useMemo, useState } from "react";
import { studioToday } from "@/lib/today";

export function ModuleScreen({
  title,
  description,
  note,
  tabs,
  empty,
  initialTab,
}: {
  title: string;
  description: string;
  note: string;
  tabs: string[];
  empty: Record<string, string>;
  initialTab?: string;
}) {
  const [tab, setTab] = useState(initialTab && tabs.includes(initialTab) ? initialTab : tabs[0] ?? "All");
  const message = useMemo(() => empty[tab] ?? empty[tabs[0]], [empty, tab, tabs]);

  return (
    <section>
      <h1 className="text-[32px] font-semibold tracking-[-0.03em]">{title}</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6f6b64]">{description}</p>
      <p className="mt-4 rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#6f6b64]">{note}</p>
      {tabs.length > 1 ? (
        <div className="mt-5 flex flex-wrap gap-2">
          {tabs.map((item) => (
            <button
              key={item}
              onClick={() => setTab(item)}
              className={`rounded-full px-4 py-2 text-sm ${
                item === tab ? "bg-[#1c1c1a] text-white" : "border border-[#e6e1d8] bg-white text-[#6f6b64]"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      ) : null}
      <div className="mt-4 rounded-[22px] border border-[#e6e1d8] bg-white px-6 py-16 text-center">
        <p className="text-sm text-[#8a857c]">{message}</p>
      </div>
    </section>
  );
}

export function DateScreen({
  title,
  description,
  note,
  initialDate,
}: {
  title: string;
  description: string;
  note: string;
  initialDate?: string;
}) {
  const [date, setDate] = useState(() => initialDate || studioToday());
  const label = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${date}T00:00:00`));

  return (
    <section>
      <h1 className="text-[32px] font-semibold tracking-[-0.03em]">{title}</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6f6b64]">{description}</p>
      <p className="mt-4 rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#6f6b64]">{note}</p>
      <label className="mt-5 block max-w-xs text-sm text-[#6f6b64]">
        Date
        <input
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]"
        />
      </label>
      <div className="mt-4 rounded-[22px] border border-[#e6e1d8] bg-white px-6 py-16 text-center">
        <p className="text-sm text-[#8a857c]">No attendance has been saved for {label}.</p>
      </div>
    </section>
  );
}
