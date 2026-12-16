import { saveMaterial } from "@/app/actions/materials";
import { MaterialForm } from "@/components/material-form";
import { loadMaterialCentre } from "@/lib/materials";

export const dynamic = "force-dynamic";

export default async function NewMaterialPage() {
  const data = await loadMaterialCentre({ includeProjects: false });
  if (!data.access.admin) {
    return <p className="text-sm text-[#6f6b64]">Only an admin can add a material.</p>;
  }
  return <MaterialForm action={saveMaterial} suppliers={data.suppliers} categories={data.categoryOptions} units={data.units} title="Add material" description="This creates a studio stock item. Quantity changes when you receive, issue, or return it." />;
}
