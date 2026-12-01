"use client";

import { useState } from "react";

export function RecordForm({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description: string;
  action: (formData: FormData) => Promise<{ error: string | null } | undefined>;
  children: React.ReactNode;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <section className="max-w-xl">
      <h1 className="text-[32px] font-semibold tracking-[-0.03em]">{title}</h1>
      <p className="mt-2 text-sm leading-6 text-[#6f6b64]">{description}</p>
      <form
        className="mt-5 space-y-4 rounded-[22px] border border-[#e6e1d8] bg-white p-5"
        action={async (formData) => {
          setPending(true);
          setError(null);
          try {
            const result = await action(formData);
            setError(result?.error ?? null);
          } catch (caught) {
            const digest = typeof caught === "object" && caught && "digest" in caught ? String(caught.digest) : "";
            if (digest.startsWith("NEXT_REDIRECT")) throw caught;
            setError("That was not saved.");
          } finally {
            setPending(false);
          }
        }}
      >
        {children}
        {error ? <p className="text-sm text-[#8a4032]">{error}</p> : null}
        <button disabled={pending} className="h-11 rounded-full bg-[#1c1c1a] px-5 text-sm text-white disabled:opacity-60">
          {pending ? "Saving..." : "Save"}
        </button>
      </form>
    </section>
  );
}

export function Field({
  label,
  name,
  type = "text",
  required = false,
  defaultValue,
  step,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  defaultValue?: string | number;
  step?: string;
}) {
  return (
    <label className="block text-sm text-[#6f6b64]">
      {label}
      <input
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue}
        step={step}
        className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]"
      />
    </label>
  );
}
