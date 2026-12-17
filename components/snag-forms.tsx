"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { addSnagComment, updateSnagStatus, uploadSnagEvidence } from "@/app/actions/snags";
import { FileField } from "@/components/file-field";
import { statusTone } from "@/lib/status-tone";
import { snagStatusLabel } from "@/lib/snag-labels";
import { useFormError } from "@/lib/use-form-error";

const nextStatus: Record<string, string[]> = {
  reported: ["assigned"],
  assigned: ["in_progress"],
  in_progress: ["rectification_submitted", "under_review"],
  rectification_submitted: ["under_review"],
  under_review: ["resolved", "rework_required"],
  rework_required: ["in_progress"],
  resolved: ["closed"],
};

export function SnagStatusForm({
  id,
  projectId,
  status,
  canReview,
  isAssignee,
}: {
  id: string;
  projectId: string;
  status: string;
  canReview: boolean;
  isAssignee: boolean;
}) {
  const router = useRouter();
  const [error, setError, formRef] = useFormError();
  const [pending, setPending] = useState(false);
  const options = (nextStatus[status] ?? []).filter((item) => {
    if (["resolved", "closed", "rework_required", "under_review"].includes(item) && item !== "rectification_submitted") return canReview;
    return canReview || isAssignee;
  });

  if (options.length === 0) return null;

  return (
    <form ref={formRef}
      className="space-y-3 rounded-[22px] border border-[#e6e1d8] bg-white p-5"
      action={async (formData) => {
        setPending(true);
        const result = await updateSnagStatus(formData);
        setPending(false);
        setError(result?.error ?? null);
        if (!result?.error) router.refresh();
      }}
    >
      <h2 className="text-lg font-semibold">Update status</h2>
      <p className="text-sm text-[#6f6b64]">A photo does not close a snag. A reviewer has to approve the rectification.</p>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="projectId" value={projectId} />
      <label className="block text-sm text-[#6f6b64]">
        Remarks
        <input name="remarks" className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] px-3" />
      </label>
      <div className="flex flex-wrap gap-2">
        {options.map((item) => (
          <button key={item} name="status" value={item} disabled={pending} className={`h-11 rounded-full px-4 text-sm disabled:opacity-60 ${statusTone(item).soft}`}>
            {pending ? "Saving..." : snagStatusLabel(item)}
          </button>
        ))}
      </div>
      {error ? <p className="text-sm text-[#8a4032]">{error}</p> : null}
    </form>
  );
}

export function SnagCommentForm({ id, projectId }: { id: string; projectId: string }) {
  const router = useRouter();
  const [error, setError, formRef] = useFormError();
  return (
    <form ref={formRef}
      className="space-y-3"
      action={async (formData) => {
        const result = await addSnagComment(formData);
        setError(result?.error ?? null);
        if (!result?.error) router.refresh();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="projectId" value={projectId} />
      <textarea name="body" required rows={3} placeholder="Progress note" className="w-full rounded-xl border border-[#e6e1d8] px-3 py-2 text-sm" />
      <button className="h-10 rounded-full bg-[#1c1c1a] px-4 text-sm text-white">Add comment</button>
      {error ? <p className="text-sm text-[#8a4032]">{error}</p> : null}
    </form>
  );
}

export function SnagUploadForm({ id, projectId, kind }: { id: string; projectId: string; kind: "reference" | "rectification" | "document" }) {
  const router = useRouter();
  const [error, setError, formRef] = useFormError();
  return (
    <form ref={formRef}
      className="space-y-3"
      action={async (formData) => {
        const result = await uploadSnagEvidence(formData);
        setError(result?.error ?? null);
        if (!result?.error) router.refresh();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="kind" value={kind} />
      <FileField name="files" accept="image/jpeg,image/png,image/webp,application/pdf" multiple label="Upload photos or documents" />
      <button className="h-10 rounded-full bg-[#1c1c1a] px-4 text-sm text-white">Upload</button>
      {error ? <p className="text-sm text-[#8a4032]">{error}</p> : null}
    </form>
  );
}
