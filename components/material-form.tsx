import { ChoiceWithOther } from "@/components/choice-field";
import { Field, RecordForm } from "@/components/record-form";
import type { MaterialRow } from "@/lib/materials";

export function MaterialForm({
  action,
  suppliers,
  categories,
  units,
  title,
  description,
  item,
}: {
  action: (formData: FormData) => Promise<{ error: string | null } | undefined>;
  suppliers: { id: string; name: string }[];
  categories: string[];
  units: { value: string; label: string }[];
  title: string;
  description: string;
  item?: MaterialRow;
}) {
  return (
    <RecordForm title={title} description={description} action={action}>
      {item ? <input type="hidden" name="id" value={item.id} /> : null}
      <Field label="Material name" name="name" required defaultValue={item?.name} />
      {item?.code ? <p className="text-sm text-[#6f6b64]">Material code <span className="font-medium text-[#1c1c1a]">{item.code}</span>. Assigned by the system and kept on every purchase, stock line, and price.</p> : <p className="text-sm text-[#6f6b64]">The material code is assigned when this is saved. It cannot be typed.</p>}
      <Field label="Brand" name="brand" defaultValue="" />
      <ChoiceWithOther
        label="Category"
        name="category"
        otherName="newCategory"
        defaultValue={item?.category ?? ""}
        options={categories.map((category) => ({ value: category, label: category }))}
        allowEmpty
        emptyLabel="Choose a category"
      />
      <label className="block text-sm text-[#6f6b64]">
        Unit
        <select name="unit" required defaultValue={item?.unit && units.some((unit) => unit.value === item.unit) ? item.unit : units[0]?.value ?? ""} className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3">
          {units.length === 0 ? <option value="">Add units in General settings</option> : null}
          {units.map((unit) => (
            <option key={unit.value} value={unit.value}>{unit.label}</option>
          ))}
        </select>
      </label>
      <Field label="Minimum stock" name="minimum" type="number" step="0.01" defaultValue={item?.minimum_qty ?? 0} />
      <Field label="Unit purchase price (AED)" name="price" type="number" step="0.01" defaultValue={item?.unit_cost ?? ""} />
      <Field label="Storage location" name="location" defaultValue={item?.storage_location ?? ""} />
      <ChoiceWithOther
        label="Supplier"
        name="supplierId"
        otherName="supplierName"
        defaultValue={item?.supplier_id ?? ""}
        options={suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }))}
        allowEmpty
        emptyLabel="No supplier"
      />
      <Field label="Description" name="notes" defaultValue={item?.notes ?? ""} />
      <Field label="Specification" name="specification" defaultValue={item?.specification ?? ""} />
      <label className="flex items-center gap-2 text-sm text-[#6f6b64]">
        <input name="active" type="checkbox" value="on" defaultChecked={item?.active ?? true} />
        Active
      </label>
    </RecordForm>
  );
}
