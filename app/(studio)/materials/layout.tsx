import { MaterialsNav } from "@/components/materials-nav";

export default function MaterialsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative rounded-[28px] border border-[#e4d2b4] bg-[linear-gradient(145deg,#e9d7b8_0%,#f6efe4_38%,#f3e6d2_100%)] px-3 py-3 sm:px-4 sm:py-4">
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[28px]">
      <svg aria-hidden className="absolute -right-6 -top-8 h-64 w-64 text-[#b8894a] opacity-35" viewBox="0 0 200 200" fill="none">
        <path d="M36 168V78h48v90" stroke="currentColor" strokeWidth="1.4" />
        <path d="M36 78c16-28 32-28 48 0" stroke="currentColor" strokeWidth="1.4" />
        <path d="M108 168V96h22v72M138 168V84h24v84" stroke="currentColor" strokeWidth="1.4" />
        <path d="M24 168h156" stroke="currentColor" strokeWidth="1.4" />
        <circle cx="150" cy="46" r="22" stroke="currentColor" strokeWidth="1.4" />
      </svg>
      <svg aria-hidden className="pointer-events-none absolute -bottom-10 -left-6 h-48 w-56 text-[#8d6840] opacity-25" viewBox="0 0 220 140" fill="none">
        <path d="M20 110V48h36v62M68 110V36h42v74M122 110V58h28v52" stroke="currentColor" strokeWidth="1.4" />
        <path d="M12 110h180" stroke="currentColor" strokeWidth="1.4" />
        <path d="M168 110c0-28 18-46 36-46" stroke="currentColor" strokeWidth="1.4" />
      </svg>
      </div>
      <div className="relative space-y-4">
        <MaterialsNav />
        {children}
      </div>
    </div>
  );
}
