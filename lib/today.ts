// The studio works in UAE time. Servers (Vercel) and toISOString() run in UTC, which put
// "today" one day behind between midnight and 4 AM in Dubai. Every "today" goes through here.
export const STUDIO_TIME_ZONE = "Asia/Dubai";

export function studioToday(date: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: STUDIO_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
