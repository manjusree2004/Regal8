import { adjustMaterial } from "@/app/actions/materials";
import { MovementForm } from "@/components/movement-form";
import { loadMaterialCentre } from "@/lib/materials";

export const dynamic = "force-dynamic";

export default async function AdjustPage() {
  const data = await loadMaterialCentre();
  if (!data.access.admin) return <p className="text-sm text-[#6f6b64]">Only an admin can adjust stock, including a balance below zero.</p>;
  return (
    <MovementForm
      title="Adjust stock"
      description="Use a positive quantity to add stock and a negative quantity to remove it. Stock below zero is saved only if you explicitly allow it."
      action={adjustMaterial}
      materials={data.items}
      allowNegative
    />
  );
}
