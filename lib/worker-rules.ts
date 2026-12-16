// Pure rules for the worker register. No imports, so the form, the server action and the node
// check (scripts/check-face-rules.mts) share them.

export const engagements = [
  { value: "freelance", label: "Freelance" },
  { value: "contract", label: "Contract" },
] as const;

export function engagementLabel(value: string | null | undefined) {
  return engagements.find((item) => item.value === value)?.label ?? null;
}

// Emirates ID: 15 digits, 784 + birth year + 7 digits + check digit. The check digit is not
// verified: its rule is not officially published, and a wrong refusal would stop a real worker.
export function readEmiratesId(value: unknown, thisYear: number) {
  const digits = String(value ?? "").replace(/[\s-]/g, "");
  if (!/^784\d{12}$/.test(digits)) return null;
  const year = Number(digits.slice(3, 7));
  return year >= 1920 && year <= thisYear ? digits : null;
}

export function showEmiratesId(digits: string) {
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7, 14)}-${digits.slice(14)}`;
}

// Set by the server as a worker's face is enrolled, replaced or removed.
const faceStatuses: Record<string, string> = {
  not_enrolled: "Not enrolled",
  in_progress: "Enrolment in progress",
  enrolled: "Enrolled",
  failed: "Enrolment failed",
  unavailable: "Reference unavailable",
};
export function faceStatusLabel(value: string) {
  return faceStatuses[value] ?? "Not enrolled";
}

export function readPhone(value: unknown) {
  const text = String(value ?? "").trim();
  if (!/^\+?[\d\s()-]+$/.test(text)) return null;
  const digits = text.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15 ? text : null;
}

export function daysLabel(days: number, agreed: number | null) {
  if (agreed) return `${days} of ${agreed} days`;
  return `${days} ${days === 1 ? "day" : "days"}`;
}

export const attendanceStatuses = [
  { value: "present", label: "Present" },
  { value: "half_day", label: "Half day" },
  { value: "absent", label: "Absent" },
  { value: "sick_leave", label: "Sick leave" },
  { value: "leave", label: "Leave" },
] as const;

export function attendanceLabel(value: string) {
  return attendanceStatuses.find((item) => item.value === value)?.label ?? value;
}

export const verifications = [
  { value: "face", label: "Face verified" },
  { value: "manual", label: "Manually verified" },
  { value: "none", label: "Not verified" },
] as const;

export function verificationLabel(value: string) {
  return verifications.find((item) => item.value === value)?.label ?? "Not verified";
}
