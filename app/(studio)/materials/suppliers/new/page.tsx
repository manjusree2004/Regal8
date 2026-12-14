import { saveSupplier } from "@/app/actions/materials";
import { Field, RecordForm } from "@/components/record-form";
import { loadMaterialCentre } from "@/lib/materials";

export const dynamic = "force-dynamic";

export default async function NewSupplierPage() {
  const data = await loadMaterialCentre();
  if (!data.access.admin) return <p className="text-sm text-[#6f6b64]">Only an admin can add a supplier.</p>;
  return (
    <RecordForm title="Add supplier" description="The supplier can then be chosen on materials and receipts." action={saveSupplier}>
      <Field label="Name" name="name" required />
      <Field label="Contact person" name="contact" />
      <Field label="Phone" name="phone" />
      <Field label="Email" name="email" type="email" />
      <Field label="Address" name="address" />
      <Field label="Categories" name="categories" />
      <Field label="Notes" name="notes" />
    </RecordForm>
  );
}
