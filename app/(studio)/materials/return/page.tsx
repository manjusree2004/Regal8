import { returnMaterial } from "@/app/actions/materials";
import { MovementForm } from "@/components/movement-form";
import { loadMaterialCentre } from "@/lib/materials";

export const dynamic = "force-dynamic";

export default async function ReturnPage({ searchParams }: { searchParams: Promise<{ material?: string; project?: string }> }) {
  const { material, project } = await searchParams;
  const data = await loadMaterialCentre();
  if (!data.access.record) return <p className="text-sm text-[#6f6b64]">Only an admin or supervisor can record a return.</p>;
  return (
    <MovementForm
      title="Return to stock"
      description="This puts the quantity back into studio stock and records which project returned it."
      action={returnMaterial}
      materials={data.items}
      projects={data.projects}
      presetMaterial={material}
      presetProject={project}
      showProject
    />
  );
}
