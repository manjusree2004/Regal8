"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { resendInvitation, revokeInvitation } from "@/app/actions/members";
import { InviteLink } from "@/components/invite-link";

export function InvitationActions({ id, status, link, name }: { id: string; status: string; link?: string | null; name?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const [freshEmailed, setFreshEmailed] = useState(false);

  if (status === "accepted" || status === "revoked") return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <form
        action={async (formData) => {
          setPending(true);
          setError(null);
          const result = await resendInvitation(formData);
          setPending(false);
          if (result && "link" in result && result.link) {
            setFresh(result.link);
            setFreshEmailed("emailed" in result && Boolean(result.emailed));
          }
          if (result?.error) setError(result.error);
          else if (result && "link" in result && result.link) router.refresh();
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
      {fresh ?? link ? (
        <div className="w-full">
          <InviteLink link={(fresh ?? link)!} name={name} emailed={fresh ? freshEmailed : false} />
        </div>
      ) : null}
    </div>
  );
}
