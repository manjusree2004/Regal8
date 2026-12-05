"use client";

import { useState } from "react";
import { updateTask } from "@/app/actions/records";
import { taskStatusColor } from "@/components/task-status-badge";

export function TaskStatusForm({ taskId, status }: { taskId: string; status: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    // key: after Update, React resets the form, and a select resets to the status it was first
    // drawn with. A new key draws a fresh form from the saved status, so the choice stays shown.
    <form
      key={status}
      className="flex flex-wrap items-center gap-2"
      action={async (formData) => {
        setPending(true);
        setError(null);
        formData.set("returnTo", window.location.pathname + window.location.search);
        try {
          const result = await updateTask(formData);
          if (result?.error) setError(result.error);
        } catch (caught) {
          const digest = typeof caught === "object" && caught && "digest" in caught ? String(caught.digest) : "";
          if (digest.startsWith("NEXT_REDIRECT")) throw caught;
          setError("The task was not updated.");
        } finally {
          setPending(false);
        }
      }}
    >
      <input type="hidden" name="taskId" value={taskId} />
      <select name="status" defaultValue={status} aria-label="Task status" style={taskStatusColor[status]} className="h-10 rounded-xl border border-[#e6e1d8] bg-white px-2 text-sm font-medium">
        <option value="pending">Pending</option>
        <option value="in_progress">In progress</option>
        <option value="delayed">Delayed</option>
        <option value="completed">Completed</option>
      </select>
      <button disabled={pending} className="h-10 rounded-full border border-[#e6e1d8] px-3 text-sm disabled:opacity-60">
        {pending ? "Saving..." : "Update"}
      </button>
      {error ? <p className="w-full text-sm text-[#8a4032]">{error}</p> : null}
    </form>
  );
}
