import Link from "@/components/intent-link";
import { ChoiceWithOther } from "@/components/choice-field";
import { Field, RecordForm } from "@/components/record-form";
import { studioToday } from "@/lib/today";

export function MovementForm({
  title,
  description,
  action,
  categories,
  units,
  projects,
  suppliers,
  materials,
  presetProject,
  showProject,
  showKind,
  allowNegative,
}: {
  title: string;
  description: string;
  action: (formData: FormData) => Promise<{ error: string | null } | undefined>;
  categories: string[];
  units: { value: string; label: string }[];
  projects?: { id: string; name: string }[];
  suppliers?: { id: string; name: string }[];
  materials?: { id: string; label: string }[];
  presetProject?: string;
  showProject?: boolean;
  showKind?: boolean;
  allowNegative?: boolean;
}) {
  const listed = materials ?? [];
  const picking = materials !== undefined;
  if (picking && listed.length === 0) {
    return (
      <section className="max-w-xl rounded-[22px] border border-[#e6e1d8] bg-white p-5">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-2 text-sm leading-6 text-[#6f6b64]">
          Add the material first. Receiving, issuing, and returns all use a material that is already in the list.
        </p>
        <Link href="/materials/new" className="mt-4 inline-flex h-11 items-center rounded-full bg-[#1c1c1a] px-5 text-sm text-white">
          Add material
        </Link>
      </section>
    );
  }

  const receive = picking && !showProject && !showKind && !allowNegative;

  return (
    <RecordForm title={title} description={description} action={action}>
      {picking ? (
        <label className="block text-sm text-[#6f6b64]">
          Material
          <select name="materialId" required defaultValue="" className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]">
            <option value="">Choose a material</option>
            {listed.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </label>
      ) : (
        <>
          <ChoiceWithOther
            label="Category"
            name="category"
            otherName="newCategory"
            options={categories.map((category) => ({ value: category, label: category }))}
            allowEmpty
            emptyLabel="Choose a category"
          />
          <Field label="Material name" name="materialName" required />
          <label className="block text-sm text-[#6f6b64]">
            Unit
            <select name="unit" defaultValue={units[0]?.value ?? ""} className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] bg-white px-3">
              {units.length === 0 ? <option value="">Add units in General settings</option> : null}
              {units.map((unit) => <option key={unit.value} value={unit.value}>{unit.label}</option>)}
            </select>
          </label>
        </>
      )}
      {showKind ? (
        <label className="block text-sm text-[#6f6b64]">
          What happened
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
      <Field label="Date" name="date" type="date" required defaultValue={studioToday()} />
      {receive ? (
        <ChoiceWithOther
          label="Supplier"
          name="supplierId"
          otherName="supplierName"
          options={(suppliers ?? []).map((supplier) => ({ value: supplier.id, label: supplier.name }))}
          allowEmpty
          emptyLabel="No supplier"
        />
      ) : null}
      {receive || showProject ? <Field label="Cost (AED)" name="price" type="number" step="0.01" /> : null}
      {showProject ? <Field label="Rent hours" name="hours" type="number" step="0.25" /> : null}
      {showProject ? <Field label="Work location or area" name="location" /> : null}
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
