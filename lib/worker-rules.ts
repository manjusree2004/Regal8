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

export function readPhone(value: unknown) {
  const text = String(value ?? "").trim();
  if (!/^\+?[\d\s()-]+$/.test(text)) return null;
  const digits = text.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15 ? text : null;
}

// At check-in the worker shows the card and its last 4 digits are typed. They must belong to the
// worker whose face was matched.
export function idVerdict(saved: string | null, typed: string) {
  if (!saved) return "This worker has no Emirates ID saved. Add it under Workers, then scan again.";
  if (!/^\d{4}$/.test(typed)) return "Type the last 4 digits of the worker's Emirates ID.";
  if (saved.slice(-4) !== typed) return "The Emirates ID does not belong to this person. Check the card and scan again.";
  return null;
}

export function daysLabel(days: number, agreed: number | null) {
  if (agreed) return `${days} of ${agreed} days`;
  return `${days} ${days === 1 ? "day" : "days"}`;
}
