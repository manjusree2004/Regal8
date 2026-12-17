"use client";

import { useState } from "react";
import { signIn } from "@/app/actions/auth";
import { useFormError } from "@/lib/use-form-error";

export default function LoginPage() {
  const [error, setError, formRef] = useFormError();
  const [pending, setPending] = useState(false);

  return (
    <main className="grid min-h-screen place-items-center bg-transparent px-4">
      <section className="page-rise w-full max-w-md rounded-[28px] border border-white/80 bg-white/90 p-8 shadow-[0_24px_70px_rgba(28,28,26,0.08)] backdrop-blur">
        <p className="text-[11px] tracking-[0.22em] text-[#8a857c]">REGAL 8</p>
        <h1 className="mt-3 text-[32px] font-semibold tracking-[-0.03em]">Sign in</h1>
        <p className="mt-2 text-sm leading-6 text-[#6f6b64]">
          Staff accounts are created by an admin. Open an invitation link to choose a password, then sign in here. There is no public registration.
        </p>
        <form ref={formRef}
          className="mt-6 space-y-4"
          action={async (formData) => {
            setPending(true);
            setError(null);
            try {
              const result = await signIn(formData);
              setError(result?.error ?? null);
            } catch (error) {
              const digest = typeof error === "object" && error && "digest" in error ? String(error.digest) : "";
              if (digest.startsWith("NEXT_REDIRECT")) throw error;
              setError("Sign-in did not complete. Stay on this page and try again.");
            } finally {
              setPending(false);
            }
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
