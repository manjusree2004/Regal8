import { Field, RecordForm } from "@/components/record-form";

export function MovementForm({
  title,
  description,
  action,
  materials,
  projects,
  suppliers,
  presetMaterial,
  presetProject,
  showProject,
  showSupplier,
  showPrice,
  showKind,
  allowNegative,
}: {
  title: string;
  description: string;
  action: (formData: FormData) => Promise<{ error: string | null } | undefined>;
  materials: { id: string; name: string; code: string | null }[];
  projects?: { id: string; name: string }[];
  suppliers?: { id: string; name: string }[];
  presetMaterial?: string;
  presetProject?: string;
  showProject?: boolean;
  showSupplier?: boolean;
  showPrice?: boolean;
  showKind?: boolean;
  allowNegative?: boolean;
}) {
  return (
    <RecordForm title={title} description={description} action={action}>
      <label className="block text-sm text-[#6f6b64]">
        Material
        <select name="materialId" required defaultValue={presetMaterial ?? ""} className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3">
          <option value="">Choose a material</option>
          {materials.map((item) => (
            <option key={item.id} value={item.id}>{item.code ? `${item.code} · ` : ""}{item.name}</option>
          ))}
        </select>
      </label>
      {showKind ? (
        <label className="block text-sm text-[#6f6b64]">
          Record
          <select name="kind" className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3" defaultValue="damage">
            <option value="damage">Damaged</option>
            <option value="waste">Wasted</option>
          </select>
        </label>
      ) : null}
      {showProject ? (
        <label className="block text-sm text-[#6f6b64]">
          Project
          <select name="projectId" required defaultValue={presetProject ?? ""} className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3">
            <option value="">Choose a project</option>
            {(projects ?? []).map((project) => (
              <option key={project.id} value={project.id}>{project.name}</option>
            ))}
          </select>
        </label>
      ) : null}
      <Field label={allowNegative ? "Quantity (use a minus to reduce stock)" : "Quantity"} name="quantity" type="number" step="0.01" required />
      {showPrice ? <Field label="Unit purchase price (AED)" name="price" type="number" step="0.01" /> : null}
      {showSupplier ? (
        <label className="block text-sm text-[#6f6b64]">
          Supplier
          <select name="supplierId" className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3">
            <option value="">No supplier</option>
            {(suppliers ?? []).map((supplier) => (
              <option key={supplier.id} value={supplier.id}>{supplier.name}</option>
            ))}
          </select>
        </label>
      ) : null}
      <Field label="Date" name="date" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} />
      <Field label="Reference" name="reference" />
      <Field label="Notes" name="notes" />
      {allowNegative ? (
        <label className="flex items-center gap-2 text-sm text-[#6f6b64]">
          <input name="allowNegative" type="checkbox" value="on" />
          Allow stock to go below zero
        </label>
      ) : null}
    </RecordForm>
  );
}
