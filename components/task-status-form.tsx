"use client";

import { useState } from "react";
import { updateTask } from "@/app/actions/records";
import { SaveButton } from "@/components/save-button";
import { statusTone } from "@/lib/status-tone";

export function TaskStatusForm({ taskId, status }: { taskId: string; status: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [value, setValue] = useState(status);
  const tone = statusTone(value);

  return (
    <form
      className="flex min-w-max flex-nowrap items-center gap-2"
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
      <select
        name="status"
        value={value}
        aria-label="Task status"
        onChange={(event) => setValue(event.target.value)}
        className={`status-select h-10 shrink-0 rounded-xl border border-transparent px-2 text-sm ${tone.soft}`}
      >
        <option value="pending">Pending</option>
        <option value="in_progress">In progress</option>
        <option value="delayed">Delayed</option>
        <option value="completed">Completed</option>
      </select>
      <SaveButton pending={pending} idle="Update" tone="line" className="h-10 shrink-0 px-3" />
      {error ? <p className="w-full text-sm text-[#8a4032]">{error}</p> : null}
    </form>
  );
}
