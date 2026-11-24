import Link from "next/link";

export const dynamic = "force-dynamic";

export default function UploadPage() {
  return (
    <section className="max-w-xl">
      <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Upload document</h1>
      <p className="mt-2 text-sm leading-6 text-[#6f6b64]">
        File storage is not connected yet, so an upload would not be saved. Open Resources to see the document library, which stays empty until Supabase storage is linked.
      </p>
      <Link href="/resources" className="mt-5 inline-block text-sm underline-offset-4 hover:underline">
        Go to resources
      </Link>
    </section>
  );
}
