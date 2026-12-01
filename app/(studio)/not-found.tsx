import Link from "@/components/intent-link";

export default function StudioNotFound() {
  return (
    <section className="max-w-xl">
      <h1 className="text-[32px] font-semibold tracking-[-0.03em]">This page is not here</h1>
      <p className="mt-2 text-sm leading-6 text-[#6f6b64]">
        The link does not match a page in REGAL 8. The task may have been removed, or the address is incomplete.
      </p>
      <div className="mt-4 flex gap-4 text-sm">
        <Link href="/tasks" className="underline-offset-4 hover:underline">Tasks</Link>
        <Link href="/" className="underline-offset-4 hover:underline">Home</Link>
      </div>
    </section>
  );
}
