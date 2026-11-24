import { issueMaterial } from "@/app/actions/materials";
import { MovementForm } from "@/components/movement-form";
import { loadMaterialCentre } from "@/lib/materials";

export const dynamic = "force-dynamic";

export default async function IssuePage({ searchParams }: { searchParams: Promise<{ material?: string; project?: string }> }) {
  const { material, project } = await searchParams;
  const data = await loadMaterialCentre();
  if (!data.access.record) return <p className="text-sm text-[#6f6b64]">Only an admin or supervisor can issue material.</p>;
  return (
    <MovementForm
      title="Issue to a project"
      description="This reduces available stock and records the material used by the project. Stock cannot go below zero."
      action={issueMaterial}
      materials={data.items}
      projects={data.projects}
      presetMaterial={material}
      presetProject={project}
      showProject
    />
  );
}
