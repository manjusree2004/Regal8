import { MaterialsNav } from "@/components/materials-nav";

export default function MaterialsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="materials-clear relative space-y-4">
      <svg aria-hidden className="pointer-events-none absolute -right-2 -top-4 h-56 w-56 text-[#8a6a3b] opacity-40" viewBox="0 0 200 200" fill="none">
        <path d="M36 168V78h48v90" stroke="currentColor" strokeWidth="1.4" />
        <path d="M36 78c16-28 32-28 48 0" stroke="currentColor" strokeWidth="1.4" />
        <path d="M108 168V96h22v72M138 168V84h24v84" stroke="currentColor" strokeWidth="1.4" />
        <path d="M24 168h156" stroke="currentColor" strokeWidth="1.4" />
        <circle cx="150" cy="46" r="22" stroke="currentColor" strokeWidth="1.4" />
      </svg>
      <div className="relative space-y-4">
        <MaterialsNav />
        {children}
      </div>
    </div>
  );
}
