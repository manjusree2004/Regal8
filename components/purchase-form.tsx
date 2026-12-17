"use client";

import { useState } from "react";
import { useFormError } from "@/lib/use-form-error";

type Choice = { id: string; label: string };
type UnitChoice = { value: string; label: string };

export function PurchaseForm({
  action,
  suppliers,
  materials,
  projects,
  units,
  vatRate,
}: {
  action: (formData: FormData) => Promise<{ error: string | null } | undefined>;
  suppliers: Choice[];
  materials: Choice[];
  projects: Choice[];
  units: UnitChoice[];
  vatRate: number;
}) {
  const [lines, setLines] = useState([0]);
  const [error, setError, formRef] = useFormError();
  const [pending, setPending] = useState(false);
  const [totals, setTotals] = useState({ subtotal: 0, tax: 0 });

  function recount(form: HTMLFormElement) {
    const quantities = [...form.querySelectorAll<HTMLInputElement>("input[name='lineQty']")].map((input) => Number(input.value) || 0);
    const prices = [...form.querySelectorAll<HTMLInputElement>("input[name='linePrice']")].map((input) => Number(input.value) || 0);
    const subtotal = quantities.reduce((sum, quantity, index) => sum + quantity * (prices[index] ?? 0), 0);
    const tax = Math.round(subtotal * vatRate * 100) / 100;
    const taxInput = form.elements.namedItem("tax") as HTMLInputElement | null;
    if (taxInput) taxInput.value = tax.toFixed(2);
    setTotals({ subtotal, tax });
  }

  return (
    <form ref={formRef}
      action={async (formData) => {
        setPending(true);
        setError(null);
        const result = await action(formData);
        setPending(false);
        if (result?.error) setError(result.error);
      }}
      className="space-y-5"
      onChange={(event) => recount(event.currentTarget)}
    >
      <div>
        <h3 className="text-sm font-semibold">Purchase Details</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="text-xs text-[#6f6b64]">
            Supplier *
            <select name="supplierId" required className="mt-1 h-11 w-full rounded-xl border border-[#e7e0d4] px-3 text-sm text-[#1c1c1a]">
              <option value="">Choose a supplier</option>
              {suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.label}</option>)}
            </select>
          </label>
          <label className="text-xs text-[#6f6b64]">
            Invoice No.
            <input name="invoice" className="mt-1 h-11 w-full rounded-xl border border-[#e7e0d4] px-3 text-sm" />
          </label>
          <label className="text-xs text-[#6f6b64]">
            Purchase Date *
            <input name="date" type="date" required className="mt-1 h-11 w-full rounded-xl border border-[#e7e0d4] px-3 text-sm" />
          </label>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="text-xs text-[#6f6b64]">
            Or type a new supplier
            <input name="supplierName" className="mt-1 h-11 w-full rounded-xl border border-[#e7e0d4] px-3 text-sm" />
          </label>
          <label className="text-xs text-[#6f6b64]">
            Invoice date
            <input name="invoiceDate" type="date" className="mt-1 h-11 w-full rounded-xl border border-[#e7e0d4] px-3 text-sm" />
          </label>
          <label className="text-xs text-[#6f6b64]">
            Project, if this delivery is for one
            <select name="projectId" className="mt-1 h-11 w-full rounded-xl border border-[#e7e0d4] px-3 text-sm text-[#1c1c1a]">
              <option value="">Store only</option>
              {projects.map((project) => <option key={project.id} value={project.id}>{project.label}</option>)}
            </select>
          </label>
        </div>
        <input name="tax" type="hidden" defaultValue="0" />
        <label className="mt-3 block text-xs text-[#6f6b64]">
          Notes
          <input name="notes" className="mt-1 h-11 w-full rounded-xl border border-[#e7e0d4] px-3 text-sm" />
        </label>
      </div>

      <div>
        <h3 className="text-sm font-semibold">Purchase Items</h3>
        <div className="mt-3 w-full max-w-full overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead>
              <tr className="text-xs text-[#8a857c]">
                <th className="pb-2 font-medium">Material</th>
                <th className="pb-2 font-medium">Qty</th>
                <th className="pb-2 font-medium">Unit</th>
                <th className="pb-2 font-medium">Unit Price (AED)</th>
                <th className="pb-2 font-medium">Total (AED)</th>
                <th className="pb-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <Line key={line} materials={materials} units={units} onRemove={() => setLines((current) => current.filter((item) => item !== line))} />
              ))}
            </tbody>
          </table>
        </div>
        <button type="button" onClick={() => setLines((current) => [...current, (current.at(-1) ?? 0) + 1])} className="mt-3 text-sm text-[#8a6a32]">
          + Add Item
        </button>
      </div>

      <dl className="ml-auto w-full max-w-xs space-y-2 text-sm">
        <div className="flex justify-between"><dt className="text-[#8a857c]">Subtotal</dt><dd>{totals.subtotal.toFixed(2)}</dd></div>
        <div className="flex justify-between"><dt className="text-[#8a857c]">VAT ({Number((vatRate * 100).toFixed(2))}%)</dt><dd>{totals.tax.toFixed(2)}</dd></div>
        <div className="flex justify-between border-t border-[#efe6d8] pt-2 text-base font-semibold"><dt>Total Amount (AED)</dt><dd>{(totals.subtotal + totals.tax).toFixed(2)}</dd></div>
      </dl>
      <button disabled={pending} className="h-10 rounded-full bg-[#c6a36a] px-4 text-sm font-medium text-[#1c1c1a]">
        {pending ? "Saving" : "Save purchase"}
      </button>
      {error ? <p className="text-sm text-[#8a4032]">{error}</p> : null}
    </form>
  );
}

function Line({ materials, units, onRemove }: { materials: Choice[]; units: UnitChoice[]; onRemove: () => void }) {
  const [qty, setQty] = useState(0);
  const [price, setPrice] = useState(0);
  return (
    <tr className="border-t border-[#f3efe8]">
      <td className="py-2 pr-2">
        <select name="lineMaterial" className="h-10 w-full min-w-[160px] rounded-xl border border-[#e7e0d4] px-2 text-sm">
          <option value="">Choose, or type below</option>
          {materials.map((material) => <option key={material.id} value={material.id}>{material.label}</option>)}
        </select>
        <input name="lineName" placeholder="New material name" className="mt-1 h-9 w-full rounded-xl border border-[#e7e0d4] px-2 text-xs" />
        <input name="lineSpec" placeholder="Specification" className="mt-1 h-9 w-full rounded-xl border border-[#e7e0d4] px-2 text-xs" />
      </td>
      <td className="py-2 pr-2 align-top">
        <input name="lineQty" type="number" min="0" step="0.001" onChange={(event) => setQty(Number(event.target.value) || 0)} className="h-10 w-20 rounded-xl border border-[#e7e0d4] px-2 text-sm" />
      </td>
      <td className="py-2 pr-2 align-top">
        <select name="lineUnit" defaultValue={units[0]?.value ?? ""} className="h-10 rounded-xl border border-[#e7e0d4] px-2 text-sm">
          {units.length === 0 ? <option value="">Add units in settings</option> : null}
          {units.map((unit) => <option key={unit.value} value={unit.value}>{unit.label}</option>)}
        </select>
      </td>
      <td className="py-2 pr-2 align-top">
        <input name="linePrice" type="number" min="0" step="0.01" onChange={(event) => setPrice(Number(event.target.value) || 0)} className="h-10 w-24 rounded-xl border border-[#e7e0d4] px-2 text-sm" />
      </td>
      <td className="py-2 pr-2 align-top">{(qty * price).toFixed(2)}</td>
      <td className="py-2 align-top">
        <button type="button" onClick={onRemove} aria-label="Remove item" className="grid h-10 w-10 place-items-center rounded-xl text-[#c4554a]">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 7h16M9 7V5h6v2M8 7l1 13h6l1-13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      </td>
    </tr>
  );
}
