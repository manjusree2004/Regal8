// One colour per task status, used for the badge in lists and for the status dropdown.
// Inline colours, so the page's own card and input styles cannot wash them out.
export const taskStatusLabel: Record<string, string> = {
  pending: "Pending",
  in_progress: "In progress",
  delayed: "Delayed",
  completed: "Completed",
};

export const taskStatusColor: Record<string, { background: string; color: string }> = {
  pending: { background: "#f6e7c8", color: "#7a5418" },
  in_progress: { background: "#dde8f6", color: "#2b5687" },
  delayed: { background: "#f7dad3", color: "#9a3420" },
  completed: { background: "#d8eee1", color: "#23734b" },
};

export function TaskStatusBadge({ status, overdue = false }: { status: string; overdue?: boolean }) {
  const colors = overdue && status !== "completed" && status !== "delayed" ? taskStatusColor.delayed : taskStatusColor[status];
  return (
    <span
      className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium leading-5"
      style={colors ?? { background: "#eeeae3", color: "#6f6b64" }}
    >
      {taskStatusLabel[status] ?? status}
      {overdue && status !== "completed" ? " · Overdue" : ""}
    </span>
  );
}
