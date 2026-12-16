// Building permit amendment and completion approval in Ajman, as given by the studio (Dec 2026).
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
