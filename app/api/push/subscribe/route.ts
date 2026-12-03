import { NextResponse } from "next/server";
import { deliverPushes, saveSubscription } from "@/lib/alerts";
import { loadStudioSession } from "@/lib/studio";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const session = await loadStudioSession();
  if (!session.signedIn || !session.userId) {
    return NextResponse.json({ error: "Sign in is required." }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as {
    endpoint?: string;
    keys?: { p256dh?: string; auth?: string };
  } | null;
  const endpoint = body?.endpoint ?? "";
  const p256dh = body?.keys?.p256dh ?? "";
  const auth = body?.keys?.auth ?? "";
  if (!endpoint || !p256dh || !auth) {
    return NextResponse.json({ error: "The phone did not send a complete subscription." }, { status: 400 });
  }
  // Push services (Google, Apple, Mozilla, Microsoft) always give an https address. Refusing
  // anything else stops a signed-in person from making this server post to an address of
  // their choosing.
  let pushUrl: URL | null = null;
  try {
    pushUrl = new URL(endpoint);
  } catch {
    pushUrl = null;
  }
  if (!pushUrl || pushUrl.protocol !== "https:" || endpoint.length > 1000 || p256dh.length > 200 || auth.length > 100) {
    return NextResponse.json({ error: "The phone sent a subscription this server cannot use." }, { status: 400 });
  }
  const saved = await saveSubscription({ userId: session.userId, endpoint, p256dh, auth });
  if (saved.error) return NextResponse.json({ error: saved.error }, { status: 500 });
  await deliverPushes(session.userId);
  return NextResponse.json({ ok: true });
}
