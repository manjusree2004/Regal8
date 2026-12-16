import { notFound } from "next/navigation";
import { saveMaterial } from "@/app/actions/materials";
import { MaterialForm } from "@/components/material-form";
import { loadMaterialCentre } from "@/lib/materials";

export const dynamic = "force-dynamic";

export default async function EditMaterialPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await loadMaterialCentre();
  if (!data.access.admin) return <p className="text-sm text-[#6f6b64]">Only an admin can edit a material.</p>;
  const item = data.items.find((row) => row.id === id);
  if (!item) notFound();
  return (
    <MaterialForm
      action={saveMaterial}
      suppliers={data.suppliers}
      categories={data.categoryOptions}
      units={data.units}
      title="Edit material"
      description="Saving changes the catalogue. It does not change stock already received or issued."
      item={item}
    />
  );
}
