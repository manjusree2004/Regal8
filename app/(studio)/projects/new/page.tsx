import { Field, RecordForm } from "@/components/record-form";
import { createProject } from "@/app/actions/records";
import { loadStudioList } from "@/lib/studio-options";

export const dynamic = "force-dynamic";

export default async function NewProjectPage() {
  const buildings = (await loadStudioList("building_preset")).names;
  return (
    <RecordForm title="Create project" description="This saves a client and a project. Only an admin can do this." action={createProject}>
      <Field label="Project name" name="name" required />
      <Field label="Client name" name="client" required />
      <Field label="Location" name="location" />
      <label className="block text-sm text-[#6f6b64]">
        Built-up area / building configuration
        <select name="building" defaultValue="" className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]">
          <option value="">Not set</option>
          {buildings.map((item) => <option key={item} value={item}>{item}</option>)}
          <option value="custom">Custom</option>
        </select>
      </label>
      <Field label="Custom configuration, if needed" name="buildingCustom" />
      <Field label="Expected completion" name="deadline" type="date" />
      <Field label="Budget (AED), if known" name="budget" type="number" step="0.01" />
      <label className="block text-sm text-[#6f6b64]">
        Status
        <select name="status" defaultValue="planning" className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]">
          <option value="planning">Planning</option>
          <option value="active">Active</option>
          <option value="on_hold">On hold</option>
          <option value="completed">Completed</option>
        </select>
      </label>
    </RecordForm>
  );
}
