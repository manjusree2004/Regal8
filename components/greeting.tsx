"use client";

import { STUDIO_TIME_ZONE } from "@/lib/today";

// The hour in the studio's time zone, the same on the server (UTC on Vercel) and in the
// browser. Reading the local clock put "Good afternoon" in the server HTML and "Good evening"
// in the browser, which React reported as a hydration error (#418) on the live site.
function studioHour(date: Date) {
  const hour = new Intl.DateTimeFormat("en-GB", { timeZone: STUDIO_TIME_ZONE, hour: "numeric", hourCycle: "h23" }).format(date);
  return Number(hour);
}

export function Greeting() {
  const hour = studioHour(new Date());
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <p className="text-sm text-[#6f6b64] sm:text-base" suppressHydrationWarning>
      {hello},
    </p>
  );
}
