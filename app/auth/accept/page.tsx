"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { markInvitationAccepted } from "@/app/actions/members";
import { createBrowserSupabase } from "@/lib/supabase/browser";

export default function AcceptInvitePage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("Checking the invitation link...");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const supabase = createBrowserSupabase();
    if (!supabase) {
      setMessage("Supabase is not connected, so this link cannot be accepted here.");
      return;
    }
    let active = true;

    async function establish() {
      const current = new URL(window.location.href);
      const hash = new URLSearchParams(current.hash.replace(/^#/, ""));
      const accessToken = hash.get("access_token");
      const refreshToken = hash.get("refresh_token");
      if (accessToken && refreshToken) {
        const session = await supabase!.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
        if (session.error) setError(session.error.message);
      }
      const code = current.searchParams.get("code");
      const tokenHash = current.searchParams.get("token_hash");
      const type = current.searchParams.get("type");
      if (code) {
        const exchanged = await supabase!.auth.exchangeCodeForSession(code);
        if (exchanged.error) setError(exchanged.error.message);
      } else if (tokenHash && type) {
        const verified = await supabase!.auth.verifyOtp({
          token_hash: tokenHash,
          type: type as "invite" | "recovery" | "signup" | "magiclink" | "email",
        });
        if (verified.error) setError(verified.error.message);
      }
      const { data } = await supabase!.auth.getSession();
      if (!active) return;
      if (data.session) {
        setReady(true);
        setMessage("Set a new password and confirm it. The role was chosen by an admin. After this, you can use the application.");
      } else {
        setMessage("This link did not open a session. Ask an admin to resend it, or to create the account with a password.");
      }
    }

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        setReady(true);
        setMessage("Set a new password and confirm it. The role was chosen by an admin. After this, you can use the application.");
      }
    });
    void establish();
    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  return (
    <main className="grid min-h-screen place-items-center bg-[#f3f0ea] px-4">
      <section className="w-full max-w-md rounded-[28px] border border-[#e6e1d8] bg-white p-8">
        <p className="text-[11px] tracking-[0.22em] text-[#8a857c]">REGAL 8</p>
        <h1 className="mt-3 text-[32px] font-semibold tracking-[-0.03em]">Accept invitation</h1>
        <p className="mt-2 text-sm leading-6 text-[#6f6b64]">{message}</p>
        {saved ? (
          <div className="mt-6 space-y-4 text-sm leading-6 text-[#6f6b64]">
            <p>The password is saved. Sign in, then add REGAL 8 to the home screen if you want the icon.</p>
            <p>On Android, use the browser menu and choose Install app. On iPhone, open this address in Safari, tap Share, then Add to Home Screen. The site itself works in Chrome, Safari, and other browsers.</p>
            <button type="button" className="h-11 w-full rounded-full bg-[#1c1c1a] text-sm text-white" onClick={() => router.push("/")}>
              Continue
            </button>
          </div>
        ) : null}
        {ready && !saved ? (
          <form
            className="mt-6 space-y-4"
            action={async (formData) => {
              const password = String(formData.get("password") ?? "");
              const confirm = String(formData.get("confirm") ?? "");
              if (password.length < 8) {
                setError("Use at least 8 characters.");
                return;
              }
              if (password !== confirm) {
                setError("The passwords do not match.");
                return;
              }
              const supabase = createBrowserSupabase();
              if (!supabase) return;
              setPending(true);
              const { error: updateError } = await supabase.auth.updateUser({ password });
              if (updateError) {
                setPending(false);
                setError(updateError.message);
                return;
              }
              const accepted = await markInvitationAccepted();
              if (accepted?.error) {
                setPending(false);
                setError(accepted.error);
                return;
              }
              const iphone = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
              const nav = navigator as Navigator & { standalone?: boolean };
              const installed = window.matchMedia("(display-mode: standalone)").matches || Boolean(nav.standalone);
              if (iphone && !installed) {
                setSaved(true);
                setPending(false);
                return;
              }
              router.push("/");
              router.refresh();
            }}
          >
            <label className="block text-sm text-[#6f6b64]">
              New password
              <input name="password" type="password" required minLength={8} autoComplete="new-password" className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-base text-[#1c1c1a]" />
            </label>
            <label className="block text-sm text-[#6f6b64]">
              Confirm new password
              <input name="confirm" type="password" required minLength={8} autoComplete="new-password" className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-base text-[#1c1c1a]" />
            </label>
            {error ? <p className="text-sm text-[#8a4032]">{error}</p> : null}
            <button disabled={pending} className="h-11 w-full rounded-full bg-[#1c1c1a] text-sm text-white disabled:opacity-60">
              {pending ? "Saving..." : "Save password and enter"}
            </button>
          </form>
        ) : error ? <p className="mt-4 text-sm text-[#8a4032]">{error}</p> : null}
      </section>
    </main>
  );
}
