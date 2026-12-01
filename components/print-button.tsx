"use client";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="h-11 rounded-full bg-[#1c1c1a] px-5 text-sm text-white print:hidden">
      Print or save as PDF
    </button>
  );
}
