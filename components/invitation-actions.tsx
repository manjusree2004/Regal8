"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { resendInvitation, revokeInvitation } from "@/app/actions/members";

export function InvitationActions({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (status === "accepted" || status === "revoked") return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <form
        action={async (formData) => {
          setPending(true);
          const result = await resendInvitation(formData);
          setPending(false);
          if (result?.error) setError(result.error);
          else router.push("/people?notice=resent");
        }}
      >
        <input type="hidden" name="id" value={id} />
        <button disabled={pending} className="h-10 rounded-full border border-[#e6e1d8] bg-white px-3 text-sm">Resend</button>
      </form>
      <form
        action={async (formData) => {
          setPending(true);
          const result = await revokeInvitation(formData);
          setPending(false);
          if (result?.error) setError(result.error);
        }}
      >
        <input type="hidden" name="id" value={id} />
        <button disabled={pending} className="h-10 rounded-full border border-[#e6e1d8] bg-white px-3 text-sm">Revoke</button>
      </form>
      {error ? <p className="w-full text-sm text-[#8a4032]">{error}</p> : null}
    </div>
  );
}
