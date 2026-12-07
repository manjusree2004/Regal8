"use client";

import { useState } from "react";

export function ChoiceWithOther({
  label,
  name,
  otherName,
  options,
  defaultValue = "",
  allowEmpty = false,
  emptyLabel = "Choose",
}: {
  label: string;
  name: string;
  otherName: string;
  options: { value: string; label: string }[];
  defaultValue?: string;
  allowEmpty?: boolean;
  emptyLabel?: string;
}) {
  const known = options.some((option) => option.value === defaultValue);
  const [value, setValue] = useState(defaultValue && !known ? "other" : defaultValue);

  return (
    <>
      <label className="block text-sm text-[#6f6b64]">
        {label}
        <select name={name} value={value} onChange={(event) => setValue(event.target.value)} className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]">
          {allowEmpty ? <option value="">{emptyLabel}</option> : null}
          {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          <option value="other">Other</option>
        </select>
      </label>
      {value === "other" ? (
        <label className="block text-sm text-[#6f6b64]">
          Type {label.toLowerCase()}
          <input name={otherName} required defaultValue={known ? "" : defaultValue} className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]" />
        </label>
      ) : null}
    </>
  );
}
