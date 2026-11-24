import { receiveMaterial } from "@/app/actions/materials";
import { MovementForm } from "@/components/movement-form";
import { loadMaterialCentre } from "@/lib/materials";

export const dynamic = "force-dynamic";

export default async function ReceivePage({ searchParams }: { searchParams: Promise<{ material?: string }> }) {
  const { material } = await searchParams;
  const data = await loadMaterialCentre();
  if (!data.access.record) return <p className="text-sm text-[#6f6b64]">Only an admin or supervisor can receive stock.</p>;
  return (
    <MovementForm
      title="Receive stock"
      description="A receipt increases available stock and, when a price is entered, updates the unit purchase price."
      action={receiveMaterial}
      materials={data.items}
      suppliers={data.suppliers}
      presetMaterial={material}
      showSupplier
      showPrice
    />
  );
}
