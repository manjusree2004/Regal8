"use client";

import { useState } from "react";
import { createPaymentRequest } from "@/app/actions/payments";

export function PaymentRequestForm({
  projects,
  people,
  selfApproval,
}: {
  projects: { id: string; name: string }[];
  people: { id: string; full_name: string }[];
  selfApproval: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <form
      className="mt-5 space-y-4 rounded-[22px] border border-[#e6e1d8] bg-white p-5"
      action={async (formData) => {
        setPending(true);
        const result = await createPaymentRequest(formData);
        setPending(false);
        setError(result?.error ?? null);
      }}
    >
      <label className="block text-sm text-[#6f6b64]">
        Request title
        <input name="title" required className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]" />
      </label>
      <label className="block text-sm text-[#6f6b64]">
        Amount (AED)
        <input name="amount" type="number" min="0.01" step="0.01" required className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]" />
      </label>
      <label className="block text-sm text-[#6f6b64]">
        Expense category
        <select name="category" className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3">
          <option value="Materials">Materials</option>
          <option value="Labour">Labour</option>
          <option value="Equipment">Equipment</option>
          <option value="Transportation">Transportation</option>
          <option value="Fuel">Fuel</option>
          <option value="Food">Food</option>
          <option value="Tools">Tools</option>
          <option value="Miscellaneous">Miscellaneous</option>
        </select>
      </label>
      <label className="block text-sm text-[#6f6b64]">
        Reason
        <textarea name="reason" required rows={3} className="mt-2 w-full rounded-xl border border-[#e6e1d8] px-3 py-2 text-[#1c1c1a]" />
      </label>
      <label className="block text-sm text-[#6f6b64]">
        Project, if this belongs to one
        <select name="projectId" className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3">
          <option value="">No project</option>
          {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
        </select>
      </label>
      <label className="block text-sm text-[#6f6b64]">
        Send the request to
        <select name="recipientId" required className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3">
          <option value="">Choose a person</option>
          {people.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
        </select>
      </label>
      <label className="block text-sm text-[#6f6b64]">
        Request date
        <input name="requestOn" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3" />
      </label>
      <label className="block text-sm text-[#6f6b64]">
        Due date
        <input name="dueOn" type="date" className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3" />
      </label>
      <label className="block text-sm text-[#6f6b64]">
        Supporting document or photo
        <input name="attachment" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="mt-2 block w-full text-sm" />
      </label>
      <p className="text-sm leading-6 text-[#6f6b64]">
        {selfApproval
          ? "This studio allows a person to decide their own request."
          : "You cannot approve, reject, or confirm your own request."}
      </p>
      {people.length === 0 ? <p className="text-sm text-[#8a4032]">No colleagues are available for this account to request from.</p> : null}
      {error ? <p className="text-sm text-[#8a4032]">{error}</p> : null}
      <button disabled={pending || people.length === 0} className="h-12 rounded-full bg-[#1c1c1a] px-5 text-sm text-white disabled:opacity-60">
        {pending ? "Saving..." : "Send request"}
      </button>
    </form>
  );
}
