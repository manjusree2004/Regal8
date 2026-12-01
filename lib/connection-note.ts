import { loadStudioSession } from "@/lib/studio";

export async function connectionNote(subject: string) {
  const session = await loadStudioSession();
  if (!session.configured) {
    return `${subject} will load from Supabase after the database is connected. Nothing is stored on this page yet.`;
  }
  if (!session.signedIn) {
    return "The database is connected. Sign in before records can be opened. This page does not bypass that check.";
  }
  return `Showing saved ${subject.toLowerCase()} only. If the list is empty, none have been entered yet.`;
}
