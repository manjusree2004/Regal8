"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserSupabase } from "@/lib/supabase/browser";

export default function OpenAccessPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createBrowserSupabase();
    if (!supabase) {
      setError("This link cannot be opened because the app is not connected.");
      return;
    }
    let active = true;

    async function establish() {
      const current = new URL(window.location.href);
      const hash = new URLSearchParams(current.hash.replace(/^#/, ""));
      const accessToken = hash.get("access_token");
      const refreshToken = hash.get("refresh_token");
      let failed = "";
      if (accessToken && refreshToken) {
        const session = await supabase!.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
        if (session.error) failed = session.error.message;
      }
      const code = current.searchParams.get("code");
      const tokenHash = current.searchParams.get("token_hash");
      const type = current.searchParams.get("type");
      if (code) {
        const exchanged = await supabase!.auth.exchangeCodeForSession(code);
        if (exchanged.error) failed = exchanged.error.message;
      } else if (tokenHash && type) {
        const verified = await supabase!.auth.verifyOtp({
          token_hash: tokenHash,
          type: type as "invite" | "recovery" | "signup" | "magiclink" | "email",
        });
        if (verified.error) failed = verified.error.message;
      }
      const { data } = await supabase!.auth.getSession();
      if (!active) return;
      if (data.session) {
        router.replace("/");
        router.refresh();
      } else {
        setError(failed || "This link did not open the account. Ask an admin to send it again, or sign in with the email and password.");
      }
    }

    void establish();
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <main className="grid min-h-screen place-items-center bg-[#f3f0ea] px-4">
      <section className="w-full max-w-md rounded-[28px] border border-[#e6e1d8] bg-white p-8">
        <p className="text-[11px] tracking-[0.22em] text-[#8a857c]">REGAL 8</p>
        <h1 className="mt-3 text-[32px] font-semibold tracking-[-0.03em]">Opening access</h1>
        <p className="mt-2 text-sm leading-6 text-[#6f6b64]">
          {error ?? "Checking this link. The role chosen by an admin is applied to this account."}
        </p>
      </section>
    </main>
  );
}
