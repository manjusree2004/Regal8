"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { markInvitationAccepted, renewInvitationCode } from "@/app/actions/members";
import { createBrowserSupabase } from "@/lib/supabase/browser";
import { useFormError } from "@/lib/use-form-error";

export default function AcceptInvitePage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("Checking the invitation link...");
  const [error, setError, formRef] = useFormError();
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  // An invitation link (?token_hash=...) waits for a tap before it is used. Mail scanners
  // (college and Outlook mail especially) open links in a hidden browser before the person
  // does; verifying on page load let the scanner spend the one-time code, and the real click
  // then failed. A scanner does not press buttons.
  const [tapToOpen, setTapToOpen] = useState(false);
  const [opening, setOpening] = useState(false);

  const setPasswordMessage = "Set a new password and confirm it. The role was chosen by an admin. After this, you can use the application.";
  const failedMessage = "This link did not open. It may have expired or already been used. Ask an admin to press Resend on the People page, or to send you the link on WhatsApp.";

  useEffect(() => {
    const supabase = createBrowserSupabase();
    if (!supabase) {
      setMessage("Supabase is not connected, so this link cannot be accepted here.");
      return;
    }
    let active = true;
    const current = new URL(window.location.href);
    const tokenHash = current.searchParams.get("token_hash");
    const type = current.searchParams.get("type");

    if (tokenHash && type) {
      // Do not show the form for whoever is already signed in on this browser: the password
      // must be set for the invited account, which only exists after the tap below.
      setMessage("Press Continue to open your invitation.");
      setTapToOpen(true);
      return () => {
        active = false;
      };
    }

    async function establish() {
      const hash = new URLSearchParams(current.hash.replace(/^#/, ""));
      const accessToken = hash.get("access_token");
      const refreshToken = hash.get("refresh_token");
      if (accessToken && refreshToken) {
        const session = await supabase!.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
        if (session.error) setError(session.error.message);
      }
      const code = current.searchParams.get("code");
      if (code) {
        const exchanged = await supabase!.auth.exchangeCodeForSession(code);
        if (exchanged.error) setError(exchanged.error.message);
      }
      const { data } = await supabase!.auth.getSession();
      if (!active) return;
      if (data.session) {
        setReady(true);
        setMessage(setPasswordMessage);
      } else {
        setMessage(failedMessage);
      }
    }
    void establish();
    return () => {
      active = false;
    };
  }, [failedMessage, setPasswordMessage]);

  async function openInvitation() {
    const supabase = createBrowserSupabase();
    if (!supabase) return;
    const current = new URL(window.location.href);
    const tokenHash = current.searchParams.get("token_hash") ?? "";
    const type = (current.searchParams.get("type") ?? "invite") as "invite" | "recovery" | "signup" | "magiclink" | "email";
    setOpening(true);
    setError(null);
    // No sign-out first: it was a separate round trip to Supabase (about 1.3 s, measured on
    // 3 Dec 2026). Opening the invitation replaces whoever was signed in on this browser, and
    // if it fails the password form never appears, so the password still cannot land on the
    // wrong person.
    const timeout = new Promise<{ error: Error }>((resolve) =>
      window.setTimeout(() => resolve({ error: new Error("The connection is slow. Check the internet and press Continue again.") }), 20000),
    );
    let verified = await Promise.race([supabase.auth.verifyOtp({ token_hash: tokenHash, type }), timeout]);
    // The code in the email lasts about an hour. If it ran out, links sent from 5 Dec 2026 carry
    // the account id and a signature: ask the server for a fresh code (only while the
    // invitation is still open) and try once more.
    const userId = current.searchParams.get("u");
    const key = current.searchParams.get("k");
    if (verified.error && /expired|invalid|not found/i.test(verified.error.message) && userId && key) {
      const renewed = await renewInvitationCode(userId, key).catch(() => ({ error: failedMessage, token: undefined, type: undefined }));
      if (renewed.error || !renewed.token) {
        setOpening(false);
        setError(renewed.error ?? failedMessage);
        return;
      }
      verified = await Promise.race([
        supabase.auth.verifyOtp({ token_hash: renewed.token, type: (renewed.type ?? "recovery") as typeof type }),
        timeout,
      ]);
    }
    setOpening(false);
    if (verified.error) {
      setError(/expired|invalid|not found/i.test(verified.error.message) ? failedMessage : verified.error.message);
      return;
    }
    setTapToOpen(false);
    setReady(true);
    setMessage(setPasswordMessage);
    // Clean the one-time code out of the address bar.
    window.history.replaceState(null, "", "/auth/accept");
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#f3f0ea] px-4">
      <section className="w-full max-w-md rounded-[28px] border border-[#e6e1d8] bg-white p-8">
        <p className="text-[11px] tracking-[0.22em] text-[#8a857c]">REGAL 8</p>
        <h1 className="mt-3 text-[32px] font-semibold tracking-[-0.03em]">Accept invitation</h1>
        <p className="mt-2 text-sm leading-6 text-[#6f6b64]">{message}</p>
        {tapToOpen ? (
          <div className="mt-6 space-y-3">
            <button
              type="button"
              disabled={opening}
              onClick={() => void openInvitation()}
              className="h-12 w-full rounded-full bg-[#1c1c1a] text-sm text-white disabled:opacity-60"
            >
              {opening ? "Opening..." : "Continue"}
            </button>
            {error ? <p className="text-sm text-[#8a4032]">{error}</p> : null}
          </div>
        ) : null}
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
          <form ref={formRef}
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
              // One plain page load. push + refresh fetched the home page three times.
              window.location.replace("/");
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
