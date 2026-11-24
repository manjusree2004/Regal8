import { recordLoss } from "@/app/actions/materials";
import { MovementForm } from "@/components/movement-form";
import { loadMaterialCentre } from "@/lib/materials";

export const dynamic = "force-dynamic";

export default async function LossPage({ searchParams }: { searchParams: Promise<{ material?: string }> }) {
  const { material } = await searchParams;
  const data = await loadMaterialCentre();
  if (!data.access.record) return <p className="text-sm text-[#6f6b64]">Only an admin or supervisor can record damaged or wasted material.</p>;
  return (
    <MovementForm
      title="Damaged or wasted material"
      description="This removes the quantity from available stock. It is not treated as material issued to a project."
      action={recordLoss}
      materials={data.items}
      presetMaterial={material}
      showKind
    />
  );
}
