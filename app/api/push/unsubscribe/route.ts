import { NextResponse } from "next/server";
import { removeSubscription } from "@/lib/alerts";
import { loadStudioSession } from "@/lib/studio";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const session = await loadStudioSession();
  if (!session.signedIn || !session.userId) {
    return NextResponse.json({ error: "Sign in is required." }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as { endpoint?: string } | null;
  const endpoint = body?.endpoint ?? "";
  if (!endpoint) return NextResponse.json({ ok: true });
  await removeSubscription(session.userId, endpoint);
  return NextResponse.json({ ok: true });
}
