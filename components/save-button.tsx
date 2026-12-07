"use client";

export function SaveButton({
  pending,
  idle = "Save",
  busy = "Saving",
  disabled = false,
  type = "submit",
  tone = "ink",
  className = "",
  onClick,
}: {
  pending: boolean;
  idle?: string;
  busy?: string;
  disabled?: boolean;
  type?: "submit" | "button";
  tone?: "ink" | "gold" | "line";
  className?: string;
  onClick?: () => void;
}) {
  const toneClass =
    tone === "gold"
      ? "bg-[#c4a574] text-[#1c1c1a]"
      : tone === "line"
        ? "border border-[#e6e1d8] bg-white text-[#1c1c1a]"
        : "bg-[#1c1c1a] text-white";

  return (
    <button
      type={type}
      disabled={pending || disabled}
      onClick={onClick}
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-medium disabled:opacity-60 ${toneClass} ${className}`}
    >
      <span className={`save-mark ${pending ? "is-busy" : ""}`} aria-hidden="true" />
      <span>{pending ? busy : idle}</span>
    </button>
  );
}
