import { MaterialsNav } from "@/components/materials-nav";

export default function MaterialsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-5">
      <MaterialsNav />
      {children}
    </div>
  );
}
