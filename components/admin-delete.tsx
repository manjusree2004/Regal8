"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { deleteStudioRecord } from "@/app/actions/delete";

export function AdminDelete({
  id,
  kind,
  name,
  redirectTo,
}: {
  id: string;
  kind: "task" | "expense" | "receipt" | "document" | "equipment" | "snag" | "payment" | "supplier" | "material";
  name: string;
  redirectTo?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!open) {
    return (
      <button type="button" className="h-8 rounded-full border border-[#f0c9c4] px-3 text-xs text-[#b42318]" onClick={() => setOpen(true)}>
        Delete
      </button>
    );
  }

  return (
    <form
      className="flex flex-wrap items-center gap-2"
      action={async (formData) => {
        setPending(true);
        setError(null);
        const result = await deleteStudioRecord(formData);
        setPending(false);
        if (result?.error) {
          setError(result.error);
          return;
        }
        if (redirectTo) router.push(redirectTo);
        else router.refresh();
      }}
    >
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="confirm" value="delete" />
      <span className="text-xs text-[#6f6b64]">Delete {name}?</span>
      <button type="button" className="h-8 rounded-full border border-[#e6e1d8] px-3 text-xs" onClick={() => setOpen(false)} disabled={pending}>
        Cancel
      </button>
      <button disabled={pending} className="h-8 rounded-full bg-[#b42318] px-3 text-xs text-white disabled:opacity-60">
        {pending ? "Deleting…" : "Delete"}
      </button>
      {error ? <span className="text-xs text-[#b42318]">{error}</span> : null}
    </form>
  );
}
