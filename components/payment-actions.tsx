"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { confirmPayment, decidePaymentRequest, savePaymentProof } from "@/app/actions/payments";
import { FileField } from "@/components/file-field";
import { todayIso } from "@/lib/format";
import { useFormError } from "@/lib/use-form-error";

export function PaymentDecision({ id, actions }: { id: string; actions: string[] }) {
  const router = useRouter();
  const [error, setError, formRef] = useFormError();
  const [pending, setPending] = useState<string | null>(null);

  return (
    <form ref={formRef}
      className="space-y-3 rounded-[22px] border border-[#e6e1d8] bg-white p-5"
      action={async (formData) => {
        const status = String(formData.get("status") ?? "");
        setPending(status);
        const result = await decidePaymentRequest(formData);
        setPending(null);
        setError(result?.error ?? null);
        if (!result?.error) router.refresh();
      }}
    >
      <h2 className="text-lg font-semibold">Decision</h2>
      <input type="hidden" name="id" value={id} />
      <label className="block text-sm text-[#6f6b64]">
        Note
        <input name="note" className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]" />
      </label>
      <div className="grid grid-cols-2 gap-2">
        {actions.map((status) => (
          <button
            key={status}
            name="status"
            value={status}
            disabled={pending !== null}
            className="h-12 rounded-2xl border border-[#e6e1d8] bg-[#f7f4ee] text-sm font-medium capitalize disabled:opacity-60"
          >
            {pending === status ? "Saving..." : status}
          </button>
        ))}
      </div>
      {error ? <p className="text-sm text-[#8a4032]">{error}</p> : null}
    </form>
  );
}

export function PaymentProofForm({ id, amount }: { id: string; amount: number }) {
  const router = useRouter();
  const [error, setError, formRef] = useFormError();
  const [pending, setPending] = useState(false);

  return (
    <form ref={formRef}
      className="space-y-3 rounded-[22px] border border-[#e6e1d8] bg-white p-5"
      action={async (formData) => {
        setPending(true);
        const result = await savePaymentProof(formData);
        setPending(false);
        setError(result?.error ?? null);
        if (!result?.error) router.refresh();
      }}
    >
      <h2 className="text-lg font-semibold">Payment proof</h2>
      <p className="text-sm leading-6 text-[#6f6b64]">
        Pay outside REGAL 8, then upload the screenshot. Saving the amount, date, method, and proof marks the request paid. The app does not move the money.
      </p>
      <input type="hidden" name="id" value={id} />
      <label className="block text-sm text-[#6f6b64]">
        Amount paid
        <input name="paidAmount" type="number" step="0.01" required defaultValue={amount} className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] px-3" />
      </label>
      <label className="block text-sm text-[#6f6b64]">
        Payment date
        <input name="paidOn" type="date" required defaultValue={todayIso()} className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] px-3" />
      </label>
      <label className="block text-sm text-[#6f6b64]">
        Method
        <select name="method" defaultValue="Bank transfer" className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] px-3">
          <option>Bank transfer</option>
          <option>Cash</option>
          <option>Cheque</option>
          <option>Other</option>
        </select>
      </label>
      <label className="block text-sm text-[#6f6b64]">
        Reference
        <input name="reference" className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] px-3" />
      </label>
      <FileField name="proof" accept="image/jpeg,image/png,image/webp" required label="Upload screenshot" />
      {error ? <p className="text-sm text-[#8a4032]">{error}</p> : null}
      <button disabled={pending} className="h-12 w-full rounded-full bg-[#1c1c1a] text-sm text-white disabled:opacity-60">
        {pending ? "Uploading..." : "Save proof"}
      </button>
    </form>
  );
}

export function ConfirmPaid({ id }: { id: string }) {
  const router = useRouter();
  const [error, setError, formRef] = useFormError();
  const [pending, setPending] = useState(false);

  return (
    <form ref={formRef}
      className="rounded-[22px] border border-[#e6e1d8] bg-white p-5"
      action={async (formData) => {
        setPending(true);
        const result = await confirmPayment(formData);
        setPending(false);
        setError(result?.error ?? null);
        if (!result?.error) router.refresh();
      }}
    >
      <h2 className="text-lg font-semibold">Confirm payment</h2>
      <p className="mt-2 text-sm leading-6 text-[#6f6b64]">
        Review the screenshot first. Confirming marks the request paid in REGAL 8. It does not contact the bank.
      </p>
      <input type="hidden" name="id" value={id} />
      {error ? <p className="mt-3 text-sm text-[#8a4032]">{error}</p> : null}
      <button disabled={pending} className="mt-4 h-12 w-full rounded-full bg-[#2f7d57] text-sm text-white disabled:opacity-60">
        {pending ? "Saving..." : "Mark as paid"}
      </button>
    </form>
  );
}
