"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { assignEveryProject, deleteMember, removeMemberProject } from "@/app/actions/members";

export function DeleteMemberButton({ userId, name }: { userId: string; name: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <form
      action={async () => {
        if (!window.confirm(`Delete ${name}? This removes their access.`)) return;
        setPending(true);
        const result = await deleteMember(userId);
        setPending(false);
        if (result?.error) {
          setError(result.error);
          return;
        }
        router.push("/people?notice=deleted");
        router.refresh();
      }}
    >
      <button disabled={pending} className="h-10 rounded-full border border-[#e6e1d8] px-3 text-sm text-[#8a4032] disabled:opacity-60">
        {pending ? "Deleting..." : "Delete"}
      </button>
      {error ? <p className="mt-1 text-sm text-[#8a4032]">{error}</p> : null}
    </form>
  );
}

export function RemoveProjectButton({ userId, projectId, projectName }: { userId: string; projectId: string; projectName: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <form
      className="inline"
      action={async () => {
        setPending(true);
        const result = await removeMemberProject(userId, projectId);
        setPending(false);
        if (result?.error) {
          setError(result.error);
          return;
        }
        router.refresh();
      }}
    >
      <button disabled={pending} className="text-sm text-[#8a4032] underline-offset-4 hover:underline disabled:opacity-60">
        {pending ? "Removing..." : `Remove from ${projectName}`}
      </button>
      {error ? <p className="text-sm text-[#8a4032]">{error}</p> : null}
    </form>
  );
}

export function AssignEveryProjectButton({ userId }: { userId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <form
      action={async () => {
        setPending(true);
        const result = await assignEveryProject(userId);
        setPending(false);
        if (result?.error) {
          setError(result.error);
          return;
        }
        router.refresh();
      }}
    >
      <button disabled={pending} className="h-11 rounded-full bg-[#1c1c1a] px-5 text-sm text-white disabled:opacity-60">
        {pending ? "Assigning..." : "Assign to every project"}
      </button>
      {error ? <p className="mt-2 text-sm text-[#8a4032]">{error}</p> : null}
    </form>
  );
}
