// Building permit amendment and completion approval in Ajman, as given by the studio (Dec 2026).
// The tracker (permit_steps, migration 0028) saves progress by step number: never renumber a step.
// Fees are the studio's own figures; a step with no fee had none listed.
export type PermitStep = { no: number; procedure: string; authority: string; timeline: string; fees: string[] };
export type PermitStage = { name: string; steps: PermitStep[] };

export const permitTitle = "Building Permit Amendment & Completion Approval Process";

export const permitOverall = [
  { label: "Drawing submission", value: "3 months" },
  { label: "Building permit", value: "3 days" },
];

const municipality = "Ajman Municipality";
const utility = "Etihad WE";
const step = (no: number, procedure: string, authority: string, timeline: string, fees: string[] = []): PermitStep => ({ no, procedure, authority, timeline, fees });

export const permitStages: PermitStage[] = [
  {
    name: "Revised Building Permit",
    steps: [
      step(1, "Prepare revised architectural and structural drawings", "Consultant", "3-5 days"),
      step(2, "Submit building permit modification", municipality, "1 day", ["AED 200"]),
      step(3, "Review and approve revised drawings", municipality, "2-3 days"),
    ],
  },
  {
    name: "Required Authority NOCs",
    steps: [
      step(4, "Obtain revised utility NOCs", utility, "5-10 days"),
      step(5, "Obtain other required NOCs", "Civil Defence / Sewerage / e&", "5-10 days"),
    ],
  },
  {
    name: "Final Inspection Clearance",
    steps: [
      step(6, "Receive amended building permit", municipality, "2-3 days"),
      step(7, "Complete construction and inspections", "Contractor / Consultant", "As required"),
      step(8, "Collect final inspection reports", "Consultant", "2-3 days"),
    ],
  },
  {
    name: "Building Completion Certificate",
    steps: [
      step(9, "Apply for completion certificate", municipality, "1 day", ["Residential villa: AED 500", "Commercial / others: AED 2,000"]),
      step(10, "Final building inspection", municipality, "2-3 days"),
      step(11, "Issue completion certificate", municipality, "1-2 days"),
    ],
  },
  {
    name: "Permanent Water / Electricity Connection",
    steps: [
      step(12, "Apply for permanent electricity connection", utility, "1 day"),
      step(13, "Apply for permanent water connection", utility, "1 day"),
      step(14, "Technical verification and site inspection", utility, "3-5 days"),
      step(15, "Pay connection fees and deposits", "Owner", "1 day"),
      step(16, "Install water and electricity meters", utility, "3-5 days"),
      step(17, "Final activation of services", utility, "1-2 days"),
    ],
  },
];

export const permitStates = [
  { value: "not_started", label: "Not started" },
  { value: "in_progress", label: "In progress" },
  { value: "done", label: "Done" },
  { value: "not_needed", label: "Not needed" },
] as const;
export type PermitState = (typeof permitStates)[number]["value"];

export type SavedPermitStep = {
  step_no: number; state: PermitState; due_on: string | null; done_on: string | null; reference: string | null; note: string | null;
  fee_paid: number | string | null; document_id: string | null; document_title: string | null; updated_by_name: string | null; updated_at: string;
};

export const permitSteps = permitStages.flatMap((stage) => stage.steps);

export function permitLate(saved: Pick<SavedPermitStep, "state" | "due_on"> | undefined, today: string) {
  return Boolean(saved?.due_on && saved.due_on < today && saved.state !== "done" && saved.state !== "not_needed");
}

// A step with nothing saved is "not started". Steps marked "not needed" leave the count.
export function permitSummary(saved: SavedPermitStep[], today: string) {
  const at = new Map(saved.map((row) => [row.step_no, row]));
  const needed = permitSteps.filter((item) => at.get(item.no)?.state !== "not_needed");
  const open = needed.filter((item) => at.get(item.no)?.state !== "done");
  return {
    done: needed.length - open.length,
    total: needed.length,
    late: open.filter((item) => permitLate(at.get(item.no), today)).length,
    now: open.find((item) => at.get(item.no)?.state === "in_progress") ?? open[0] ?? null,
    fees: saved.reduce((sum, row) => sum + Number(row.fee_paid ?? 0), 0),
  };
}
