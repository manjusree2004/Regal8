export type StatusTone = {
  label: string;
  soft: string;
  solid: string;
  dot: string;
  hex: string;
};

const fallback = (status: string): StatusTone => ({
  label: status.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()),
  soft: "bg-[#f3f0ea] text-[#4d4a45]",
  solid: "bg-[#1c1c1a] text-white",
  dot: "bg-[#8a857c]",
  hex: "#8a857c",
});

export const statusTones: Record<string, StatusTone> = {
  pending: {
    label: "Pending",
    soft: "bg-[#fbf4d8] text-[#7a6230]",
    solid: "bg-[#f3e3a6] text-[#1c1c1a]",
    dot: "bg-[#e6cc7a]",
    hex: "#e6cc7a",
  },
  in_progress: {
    label: "In progress",
    soft: "bg-[#f8ebe3] text-[#7a4e3a]",
    solid: "bg-[#e0b59a] text-[#1c1c1a]",
    dot: "bg-[#c9896e]",
    hex: "#c9896e",
  },
  delayed: {
    label: "Delayed",
    soft: "bg-[#f8d5cf] text-[#8a3428]",
    solid: "bg-[#c45c4a] text-white",
    dot: "bg-[#c45c4a]",
    hex: "#c45c4a",
  },
  completed: {
    label: "Completed",
    soft: "bg-[#d7f0e1] text-[#1d6b42]",
    solid: "bg-[#2f7d57] text-white",
    dot: "bg-[#2f7d57]",
    hex: "#2f7d57",
  },
  planning: {
    label: "Planning",
    soft: "bg-[#f3ead7] text-[#8a6232]",
    solid: "bg-[#c4a574] text-[#1c1c1a]",
    dot: "bg-[#c4a574]",
    hex: "#c4a574",
  },
  active: {
    label: "Active",
    soft: "bg-[#f8ebe3] text-[#7a4e3a]",
    solid: "bg-[#e0b59a] text-[#1c1c1a]",
    dot: "bg-[#c9896e]",
    hex: "#c9896e",
  },
  on_hold: {
    label: "On hold",
    soft: "bg-[#eceae4] text-[#4d4a45]",
    solid: "bg-[#6f6b64] text-white",
    dot: "bg-[#6f6b64]",
    hex: "#6f6b64",
  },
  archived: {
    label: "Archived",
    soft: "bg-[#eceae4] text-[#4d4a45]",
    solid: "bg-[#4d4a45] text-white",
    dot: "bg-[#4d4a45]",
    hex: "#4d4a45",
  },
  reported: {
    label: "Reported",
    soft: "bg-[#fbf4d8] text-[#7a6230]",
    solid: "bg-[#f3e3a6] text-[#1c1c1a]",
    dot: "bg-[#e6cc7a]",
    hex: "#e6cc7a",
  },
  assigned: {
    label: "Assigned",
    soft: "bg-[#f3ead7] text-[#8a6232]",
    solid: "bg-[#c4a574] text-[#1c1c1a]",
    dot: "bg-[#c4a574]",
    hex: "#c4a574",
  },
  rectification_submitted: {
    label: "Rectification submitted",
    soft: "bg-[#f8ebe3] text-[#7a4e3a]",
    solid: "bg-[#e0b59a] text-[#1c1c1a]",
    dot: "bg-[#c9896e]",
    hex: "#c9896e",
  },
  under_review: {
    label: "Under review",
    soft: "bg-[#ece7df] text-[#5c574e]",
    solid: "bg-[#d4cdc2] text-[#1c1c1a]",
    dot: "bg-[#9a9286]",
    hex: "#9a9286",
  },
  rework_required: {
    label: "Rework required",
    soft: "bg-[#f8d5cf] text-[#8a3428]",
    solid: "bg-[#c45c4a] text-white",
    dot: "bg-[#c45c4a]",
    hex: "#c45c4a",
  },
  resolved: {
    label: "Resolved",
    soft: "bg-[#d7f0e1] text-[#1d6b42]",
    solid: "bg-[#2f7d57] text-white",
    dot: "bg-[#2f7d57]",
    hex: "#2f7d57",
  },
  closed: {
    label: "Closed",
    soft: "bg-[#d7f0e1] text-[#1d6b42]",
    solid: "bg-[#1d6b42] text-white",
    dot: "bg-[#1d6b42]",
    hex: "#1d6b42",
  },
  approved: {
    label: "Approved",
    soft: "bg-[#f8ebe3] text-[#7a4e3a]",
    solid: "bg-[#e0b59a] text-[#1c1c1a]",
    dot: "bg-[#c9896e]",
    hex: "#c9896e",
  },
  rejected: {
    label: "Rejected",
    soft: "bg-[#f8d5cf] text-[#8a3428]",
    solid: "bg-[#c45c4a] text-white",
    dot: "bg-[#c45c4a]",
    hex: "#c45c4a",
  },
  processing: {
    label: "Processing",
    soft: "bg-[#f3ead7] text-[#8a6232]",
    solid: "bg-[#c4a574] text-[#1c1c1a]",
    dot: "bg-[#c4a574]",
    hex: "#c4a574",
  },
  paid: {
    label: "Paid",
    soft: "bg-[#d7f0e1] text-[#1d6b42]",
    solid: "bg-[#2f7d57] text-white",
    dot: "bg-[#2f7d57]",
    hex: "#2f7d57",
  },
  cancelled: {
    label: "Cancelled",
    soft: "bg-[#eceae4] text-[#4d4a45]",
    solid: "bg-[#6f6b64] text-white",
    dot: "bg-[#6f6b64]",
    hex: "#6f6b64",
  },
  accepted: {
    label: "Accepted",
    soft: "bg-[#d7f0e1] text-[#1d6b42]",
    solid: "bg-[#2f7d57] text-white",
    dot: "bg-[#2f7d57]",
    hex: "#2f7d57",
  },
  revoked: {
    label: "Revoked",
    soft: "bg-[#f8d5cf] text-[#8a3428]",
    solid: "bg-[#c45c4a] text-white",
    dot: "bg-[#c45c4a]",
    hex: "#c45c4a",
  },
};

export function statusTone(status: string) {
  return statusTones[status] ?? fallback(status);
}
