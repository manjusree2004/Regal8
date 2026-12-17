"use client";

import { useState } from "react";
import { SaveButton } from "@/components/save-button";
import { useFormError } from "@/lib/use-form-error";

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
  const [error, setError, formRef] = useFormError();
  const [pending, setPending] = useState(false);

  return (
    <section className="max-w-xl">
      <h1 className="text-[32px] font-semibold tracking-[-0.03em]">{title}</h1>
      <p className="mt-2 text-sm leading-6 text-[#6f6b64]">{description}</p>
      <form ref={formRef}
        className={`save-sheet relative mt-5 space-y-4 rounded-[22px] border border-[#e6e1d8] bg-white p-5 ${pending ? "is-saving" : ""}`}
        // Shows "Saving" at the tap itself; a state change made inside the action only appears
        // when the whole save is over, which on a slow line looked like nothing was happening.
        onSubmit={() => setPending(true)}
        action={async (formData) => {
          setPending(true);
          setError(null);
          try {
            const result = await action(formData);
            setError(result?.error ?? null);
          } catch (caught) {
            const digest = typeof caught === "object" && caught && "digest" in caught ? String(caught.digest) : "";
            if (digest.startsWith("NEXT_REDIRECT")) throw caught;
            setError("The save did not finish. Your entries are kept below.");
          } finally {
            setPending(false);
          }
        }}
      >
        {children}
        {error ? <p className="text-sm text-[#8a4032]">{error}</p> : null}
        <SaveButton pending={pending} />
        {pending ? (
          <div className="absolute inset-0 grid place-items-center rounded-[22px] bg-white/75">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#1c1c1a] px-4 py-2 text-sm text-white">
              <span className="save-mark is-busy" aria-hidden="true" />
              Saving
            </span>
          </div>
        ) : null}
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
