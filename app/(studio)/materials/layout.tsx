import { MaterialsNav } from "@/components/materials-nav";

export default function MaterialsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="materials-clear relative">
      <div className="relative space-y-4">
        <MaterialsNav />
        {children}
      </div>
    </div>
  );
}
