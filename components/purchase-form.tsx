"use client";

import { useState } from "react";
import { materialUnits } from "@/lib/material-options";

type Choice = { id: string; label: string };

export function PurchaseForm({
  action,
  suppliers,
  materials,
  projects,
}: {
  action: (formData: FormData) => Promise<{ error: string | null } | undefined>;
  suppliers: Choice[];
  materials: Choice[];
  projects: Choice[];
}) {
  const [lines, setLines] = useState([0]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [totals, setTotals] = useState({ subtotal: 0, tax: 0 });

  function recount(form: HTMLFormElement) {
    const quantities = [...form.querySelectorAll<HTMLInputElement>("input[name='lineQty']")].map((input) => Number(input.value) || 0);
    const prices = [...form.querySelectorAll<HTMLInputElement>("input[name='linePrice']")].map((input) => Number(input.value) || 0);
    const tax = Number((form.elements.namedItem("tax") as HTMLInputElement | null)?.value || 0);
    const subtotal = quantities.reduce((sum, quantity, index) => sum + quantity * (prices[index] ?? 0), 0);
    setTotals({ subtotal, tax: Number.isFinite(tax) ? tax : 0 });
  }

  return (
    <form
      action={async (formData) => {
        setPending(true);
        setError(null);
        const result = await action(formData);
        setPending(false);
        if (result?.error) setError(result.error);
      }}
      className="space-y-4 rounded-[22px] border border-[#e6e1d8] bg-white p-4"
      onChange={(event) => recount(event.currentTarget)}
    >
      <div>
        <h2 className="text-lg font-semibold">New purchase</h2>
        <p className="mt-1 text-sm text-[#6f6b64]">Saving a verified invoice receives the stock once. The same invoice is not received again.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm text-[#6f6b64]">
          Supplier
          <select name="supplierId" required className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]">
            <option value="">Choose a supplier</option>
            {suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.label}</option>)}
          </select>
        </label>
        <label className="text-sm text-[#6f6b64]">
          Or type a new supplier
          <input name="supplierName" className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3" />
        </label>
        <label className="text-sm text-[#6f6b64]">
          Invoice number
          <input name="invoice" className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3" />
        </label>
        <label className="text-sm text-[#6f6b64]">
          Invoice date
          <input name="invoiceDate" type="date" className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3" />
        </label>
        <label className="text-sm text-[#6f6b64]">
          Purchase date
          <input name="date" type="date" required className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3" />
        </label>
        <label className="text-sm text-[#6f6b64]">
          Project, if this delivery is for one
          <select name="projectId" className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]">
            <option value="">Store only</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.label}</option>)}
          </select>
        </label>
        <label className="text-sm text-[#6f6b64]">
          Tax (AED)
          <input name="tax" type="number" min="0" step="0.01" defaultValue="0" className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3" />
        </label>
        <label className="text-sm text-[#6f6b64]">
          Notes
          <input name="notes" className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3" />
        </label>
      </div>
      <div className="space-y-3">
        {lines.map((line) => (
          <div key={line} className="grid gap-2 rounded-2xl border border-[#e6e1d8] p-3 sm:grid-cols-2 lg:grid-cols-6">
            <label className="text-sm text-[#6f6b64] lg:col-span-2">
              Material
              <select name="lineMaterial" className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]">
                <option value="">Choose, or type a new one</option>
                {materials.map((material) => <option key={material.id} value={material.id}>{material.label}</option>)}
              </select>
            </label>
            <label className="text-sm text-[#6f6b64]">
              New material name
              <input name="lineName" className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3" />
            </label>
            <label className="text-sm text-[#6f6b64]">
              Specification
              <input name="lineSpec" className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3" />
            </label>
            <label className="text-sm text-[#6f6b64]">
              Quantity
              <input name="lineQty" type="number" min="0" step="0.001" className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3" />
            </label>
            <label className="text-sm text-[#6f6b64]">
              Unit
              <select name="lineUnit" defaultValue="bag" className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3">
                {materialUnits.map((unit) => <option key={unit.value} value={unit.value}>{unit.label}</option>)}
              </select>
            </label>
            <label className="text-sm text-[#6f6b64]">
              Unit price (AED)
              <input name="linePrice" type="number" min="0" step="0.01" className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3" />
            </label>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setLines((current) => [...current, current.length])} className="h-10 rounded-full border border-[#e6e1d8] px-4 text-sm">
          Add line
        </button>
        <button disabled={pending} className="h-10 rounded-full bg-[#c4a574] px-4 text-sm font-medium text-[#1c1c1a]">
          {pending ? "Saving" : "Save purchase"}
        </button>
      </div>
      <dl className="grid gap-2 rounded-2xl bg-[#fbf9f6] p-4 text-sm sm:grid-cols-3">
        <div><dt className="text-[#8a857c]">Subtotal</dt><dd className="text-lg font-semibold">{totals.subtotal.toFixed(2)}</dd></div>
        <div><dt className="text-[#8a857c]">Tax</dt><dd className="text-lg font-semibold">{totals.tax.toFixed(2)}</dd></div>
        <div><dt className="text-[#8a857c]">Total (AED)</dt><dd className="text-lg font-semibold">{(totals.subtotal + totals.tax).toFixed(2)}</dd></div>
      </dl>
      {error ? <p className="text-sm text-[#8a4032]">{error}</p> : null}
    </form>
  );
}
