export type WageScope = "each" | "all";

export function clockMinutes(value: string | null) {
  if (!value) return null;
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

export function shiftHours(timeIn: string | null, timeOut: string | null) {
  const start = clockMinutes(timeIn);
  const end = clockMinutes(timeOut);
  if (start === null || end === null || end <= start) return null;
  return (end - start) / 60;
}

export function dayPay(input: {
  wageType: string | null;
  wageRate: number | null;
  timeIn: string | null;
  timeOut: string | null;
  quantity: number;
  wageScope: WageScope;
  standardHours: number;
  otMultiplier: number;
}) {
  if (input.wageRate === null) return null;
  const worked = shiftHours(input.timeIn, input.timeOut);
  if (input.wageType !== "fixed" && worked === null) return null;
  const standard = Math.max(input.standardHours || 8, 0.01);
  const regular = worked === null ? 0 : Math.min(worked, standard);
  const overtime = worked === null ? 0 : Math.max(worked - standard, 0);
  const rate = input.wageRate;
  const multiplier = input.otMultiplier || 1.25;
  let one = rate;
  if (input.wageType === "hourly") one = regular * rate + overtime * rate * multiplier;
  else if (input.wageType !== "fixed") one = rate + overtime * (rate / standard) * multiplier;
  const people = input.wageScope === "all" ? 1 : Math.max(input.quantity, 1);
  return Math.round(one * people * 100) / 100;
}
