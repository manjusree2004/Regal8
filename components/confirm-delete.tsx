"use client";

import { useState } from "react";

export function ConfirmDelete({
  action,
  id,
  confirmText,
}: {
  action: (formData: FormData) => Promise<{ error: string | null } | undefined>;
  id: string;
  confirmText: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <form
      action={async (formData) => {
        if (!window.confirm(confirmText)) return;
        setPending(true);
        const result = await action(formData);
        setPending(false);
        setError(result?.error ?? null);
      }}
    >
      <input type="hidden" name="id" value={id} />
      {error ? <p className="mb-2 text-sm text-[#8a4032]">{error}</p> : null}
      <button disabled={pending} className="text-sm text-[#8a4032] underline-offset-4 hover:underline disabled:opacity-60">
        {pending ? "Removing..." : "Remove material"}
      </button>
    </form>
  );
}
