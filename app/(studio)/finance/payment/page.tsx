import { recordPayment } from "@/app/actions/records";
import { Field, RecordForm } from "@/components/record-form";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

export default async function PaymentPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const { project } = await searchParams;
  const session = await loadStudioSession();
  if (session.signedIn && session.role !== "admin") {
    return <section className="max-w-xl"><h1 className="text-[32px] font-semibold tracking-[-0.03em]">Record payment</h1><p className="mt-3 rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#6f6b64]">Only an Owner / Admin can add this.</p></section>;
  }
  const supabase = session.signedIn ? await createClient() : null;
  const { data } = supabase ? await supabase.from("projects").select("id, name") : { data: [] };

  return (
    <RecordForm title="Record payment" description="Money received from the client. Only an admin can save this." action={recordPayment}>
      {project ? <input type="hidden" name="back" value="project" /> : null}
      <label className="block text-sm text-[#6f6b64]">
        Project
        <select name="projectId" required defaultValue={project ?? ""} className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3">
          <option value="">Choose a project</option>
          {(data ?? []).map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </select>
      </label>
      <Field label="Amount before VAT (AED)" name="amount" type="number" step="0.01" required />
      <Field label="Date" name="date" type="date" required />
      <label className="block text-sm text-[#6f6b64]">
        Method
        <select name="method" className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3" defaultValue="transfer">
          <option value="transfer">Bank transfer</option>
          <option value="cash">Cash</option>
          <option value="cheque">Cheque</option>
        </select>
      </label>
      <Field label="Reference" name="reference" />
    </RecordForm>
  );
}
