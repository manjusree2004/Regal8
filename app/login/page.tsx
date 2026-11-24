"use client";

import { useState } from "react";
import { signIn } from "@/app/actions/auth";

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <main className="grid min-h-screen place-items-center bg-[#f3f0ea] px-4">
      <section className="w-full max-w-md rounded-[28px] border border-[#e6e1d8] bg-white p-8">
        <p className="text-[11px] tracking-[0.22em] text-[#8a857c]">REGAL 8</p>
        <h1 className="mt-3 text-[32px] font-semibold tracking-[-0.03em]">Sign in</h1>
        <p className="mt-2 text-sm leading-6 text-[#6f6b64]">
          Staff accounts are created by an admin. Open an invitation link to choose a password, then sign in here. There is no public registration.
        </p>
        <form
          className="mt-6 space-y-4"
          action={async (formData) => {
            setPending(true);
            const result = await signIn(formData);
            setPending(false);
            setError(result?.error ?? null);
          }}
        >
          <label className="block text-sm text-[#6f6b64]">
            Email
            <input name="email" type="email" required autoComplete="username" className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-base text-[#1c1c1a]" />
          </label>
          <label className="block text-sm text-[#6f6b64]">
            Password
            <input name="password" type="password" required autoComplete="current-password" className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-base text-[#1c1c1a]" />
          </label>
          {error ? <p className="text-sm text-[#8a4032]">{error}</p> : null}
          <button disabled={pending} className="h-11 w-full rounded-full bg-[#1c1c1a] text-sm text-white disabled:opacity-60">
            {pending ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </section>
    </main>
  );
}
