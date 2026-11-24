import { Field, RecordForm } from "@/components/record-form";
import { materialUnits, type MaterialRow } from "@/lib/materials";

export function MaterialForm({
  action,
  suppliers,
  categories,
  title,
  description,
  item,
}: {
  action: (formData: FormData) => Promise<{ error: string | null } | undefined>;
  suppliers: { id: string; name: string }[];
  categories: string[];
  title: string;
  description: string;
  item?: MaterialRow;
}) {
  return (
    <RecordForm title={title} description={description} action={action}>
      {item ? <input type="hidden" name="id" value={item.id} /> : null}
      <Field label="Material name" name="name" required defaultValue={item?.name} />
      <Field label="Material code" name="code" defaultValue={item?.code ?? ""} />
      <label className="block text-sm text-[#6f6b64]">
        Category
        <select name="category" defaultValue={item?.category ?? ""} className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3">
          <option value="">No category</option>
          {categories.map((category) => <option key={category} value={category}>{category}</option>)}
          {item?.category && !categories.includes(item.category) ? <option value={item.category}>{item.category}</option> : null}
        </select>
      </label>
      <Field label="Or add a category" name="newCategory" />
      <label className="block text-sm text-[#6f6b64]">
        Unit
        <select name="unit" required defaultValue={item?.unit ?? "piece"} className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3">
          {materialUnits.map((unit) => (
            <option key={unit.value} value={unit.value}>{unit.label}</option>
          ))}
        </select>
      </label>
      <Field label="Minimum stock" name="minimum" type="number" step="0.01" defaultValue={item?.minimum_qty ?? 0} />
      <Field label="Unit purchase price (AED)" name="price" type="number" step="0.01" defaultValue={item?.unit_cost ?? ""} />
      <Field label="Storage location" name="location" defaultValue={item?.storage_location ?? ""} />
      <label className="block text-sm text-[#6f6b64]">
        Supplier
        <select name="supplierId" defaultValue={item?.supplier_id ?? ""} className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3">
          <option value="">No supplier yet</option>
          {suppliers.map((supplier) => (
            <option key={supplier.id} value={supplier.id}>{supplier.name}</option>
          ))}
        </select>
      </label>
      <Field label="Description" name="notes" defaultValue={item?.notes ?? ""} />
      <Field label="Specification" name="specification" defaultValue={item?.specification ?? ""} />
      <label className="flex items-center gap-2 text-sm text-[#6f6b64]">
        <input name="active" type="checkbox" value="on" defaultChecked={item?.active ?? true} />
        Active
      </label>
    </RecordForm>
  );
}
