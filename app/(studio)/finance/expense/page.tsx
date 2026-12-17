import { createExpense } from "@/app/actions/records";
import { ExpenseProofField } from "@/components/expense-proof-field";
import { Field, RecordForm } from "@/components/record-form";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

export default async function ExpensePage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const { project } = await searchParams;
  const session = await loadStudioSession();
  if (session.signedIn && session.role !== "admin") {
    return <section className="max-w-xl"><h1 className="text-[32px] font-semibold tracking-[-0.03em]">Add expense</h1><p className="mt-3 rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#6f6b64]">Only an Owner / Admin can add this.</p></section>;
  }
  const supabase = session.signedIn ? await createClient() : null;
  const { data } = supabase ? await supabase.from("projects").select("id, name") : { data: [] };

  return (
    <RecordForm title="Add expense" description="Running costs, with the bill or a transfer screenshot when you have one. Labour, materials used, and rental stay in their own records." action={createExpense}>
      {project ? <input type="hidden" name="back" value="project" /> : null}
      <ProjectSelect projects={data ?? []} project={project} />
      <label className="block text-sm text-[#6f6b64]">
        Category
        <select name="category" className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3" defaultValue="miscellaneous">
          <option value="transportation">Transportation</option>
          <option value="fuel">Fuel</option>
          <option value="food">Food</option>
          <option value="tools">Tools</option>
          <option value="miscellaneous">Miscellaneous</option>
        </select>
      </label>
      <Field label="Amount before VAT (AED)" name="amount" type="number" step="0.01" required />
      <Field label="Date" name="date" type="date" required />
      <Field label="Description" name="description" />
      <ExpenseProofField />
      <label className="flex items-center gap-2 text-sm text-[#6f6b64]">
        <input name="vat" type="checkbox" defaultChecked />
        Apply VAT
      </label>
    </RecordForm>
  );
}

function ProjectSelect({ projects, project }: { projects: { id: string; name: string }[]; project?: string }) {
  return (
    <label className="block text-sm text-[#6f6b64]">
      Project
      <select name="projectId" required defaultValue={project ?? ""} className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]">
        <option value="">Choose a project</option>
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </select>
    </label>
  );
}
