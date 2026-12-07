export const snagCategories = [
  "Civil Work",
  "Electrical",
  "Plumbing",
  "Flooring and Tiles",
  "Painting and Finishing",
  "Carpentry",
  "Interior Work",
  "Fixtures and Fittings",
  "Alteration",
  "Other",
] as const;

export const snagStatuses = [
  "reported",
  "assigned",
  "in_progress",
  "rectification_submitted",
  "under_review",
  "rework_required",
  "resolved",
  "closed",
] as const;

export function snagStatusLabel(status: string) {
  return status.replaceAll("_", " ");
}
