import { PermitStepRow } from "@/components/permit-step-row";
import { displayDate, money } from "@/lib/format";
import { permitLate, permitStages, permitSummary, type SavedPermitStep } from "@/lib/permit-process";
import { createClient } from "@/lib/supabase/server";
import { studioToday } from "@/lib/today";

export async function PermitTracker({ projectId, canEdit, canSeeCosts }: { projectId: string; canEdit: boolean; canSeeCosts: boolean }) {
  const supabase = await createClient();
  const [saved, files] = await Promise.all([
    supabase!.rpc("permit_steps_for", { p_project: projectId }),
    canEdit
      ? supabase!.from("documents").select("id, title").eq("project_id", projectId).eq("archived", false).or("current_path.is.null,current_path.not.like.site-photos/*").order("created_at", { ascending: false }).limit(200)
      : null,
  ]);
  if (saved.error) {
    return <p className="rounded-[22px] border border-[#e6e1d8] bg-white p-5 text-sm text-[#8a4032]">{/permit_steps_for/.test(saved.error.message) ? "Apply database migration 0028_permit_steps.sql first." : saved.error.message}</p>;
  }
  const rows = (saved.data ?? []) as SavedPermitStep[];
  const today = studioToday();
  const summary = permitSummary(rows, today);
  const at = new Map(rows.map((row) => [row.step_no, row]));

  return (
    <div className="space-y-4">
      <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="text-lg font-semibold">Permits</h2>
          <p className="text-sm text-[#6f6b64]">
            {summary.done} of {summary.total} steps done
            {summary.late ? <span className="text-[#8a3428]"> · {summary.late} late</span> : null}
            {canSeeCosts && summary.fees ? ` · fees paid ${money(summary.fees)}` : ""}
          </p>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#f0ece6]"><div className="h-full rounded-full bg-[#2f7d57]" style={{ width: `${summary.total ? (summary.done / summary.total) * 100 : 0}%` }} /></div>
        <p className="mt-4 text-xs text-[#8a857c]">{summary.now ? "Next step" : "All steps are finished"}</p>
        {summary.now ? (
          <p className="mt-1 text-base font-medium">
            {summary.now.no}. {summary.now.procedure}
            <span className="block text-sm font-normal text-[#6f6b64]">{summary.now.authority}{at.get(summary.now.no)?.due_on ? ` · due ${displayDate(at.get(summary.now.no)!.due_on)}` : ""}</span>
          </p>
        ) : null}
      </article>
      {permitStages.map((stage) => (
        <section key={stage.name} className="overflow-hidden rounded-[22px] border border-[#e6e1d8] bg-white">
          <h3 className="bg-[#f3e6cf] px-4 py-3 text-sm font-semibold text-[#6b4a22]">{stage.name}</h3>
          <ol>
            {stage.steps.map((step) => {
              const row = at.get(step.no);
              return <PermitStepRow key={`${step.no}-${row?.updated_at ?? ""}`} projectId={projectId} step={step} saved={row ?? null} late={permitLate(row, today)} today={today} canEdit={canEdit} canSeeCosts={canSeeCosts} files={files?.data ?? []} />;
            })}
          </ol>
        </section>
      ))}
      {canSeeCosts ? <p className="px-1 text-xs text-[#8a857c]">Fees here are only a note on the step. To count one in the project&apos;s costs, add it under Finance as an expense.</p> : null}
    </div>
  );
}
