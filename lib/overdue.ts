import { studioToday } from "@/lib/today";

// A task is overdue when it is still open (pending or in progress) and its due date has passed
// in UAE time. This is worked out on screen only: the saved status is not changed, so a
// supervisor still decides when a task is formally marked "Delayed".
export function isOverdue(task: { status: string; deadline: string | null }, today: string = studioToday()) {
  return (task.status === "pending" || task.status === "in_progress") && Boolean(task.deadline) && String(task.deadline) < today;
}

// Delayed filter = tasks marked delayed + tasks that are overdue.
export function countsAsDelayed(task: { status: string; deadline: string | null }, today: string = studioToday()) {
  return task.status === "delayed" || isOverdue(task, today);
}
