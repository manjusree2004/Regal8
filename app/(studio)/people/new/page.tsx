import Link from "@/components/intent-link";
import { AddMemberForm } from "@/components/add-member-form";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

export default async function AddMemberPage() {
  const session = await loadStudioSession();
  if (!session.signedIn || session.role !== "admin") {
    return <p className="text-sm text-[#6f6b64]">Only an admin can add a member.</p>;
  }

  return (
    <section className="max-w-xl">
      <Link href="/people" className="text-sm text-[#6f6b64] underline-offset-4 hover:underline">All members</Link>
      <h1 className="mt-3 text-[32px] font-semibold tracking-[-0.03em]">Add member</h1>
      <AddMemberForm />
    </section>
  );
}
