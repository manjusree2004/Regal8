export default function StudioLoading() {
  return (
    <div className="space-y-4" aria-hidden="true">
      <div className="h-10 w-48 animate-pulse rounded-2xl bg-[#e7e2d8]" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-24 animate-pulse rounded-[22px] bg-[#e7e2d8]" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-[22px] bg-[#e7e2d8]" />
    </div>
  );
}
