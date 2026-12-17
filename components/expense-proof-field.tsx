"use client";

import { useRef, useState } from "react";
import { prepareStudioFile } from "@/lib/prepare-studio-file";

// One file per expense: the bill, the receipt or the transfer screenshot.
export function ExpenseProofField() {
  const [file, setFile] = useState<{ body: string; name: string } | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  async function onFile(input: HTMLInputElement) {
    const chosen = input.files?.[0];
    const turn = ++latest.current;
    setError(null);
    setFile(null);
    setPreparing(Boolean(chosen));
    // The form cannot be saved until the file is ready, or the expense would go in without it.
    input.setCustomValidity(chosen ? "Wait a moment, the file is still being prepared." : "");
    if (!chosen) return;
    const prepared = await prepareStudioFile(chosen);
    if (turn !== latest.current) return;
    input.setCustomValidity("");
    setPreparing(false);
    if ("error" in prepared) {
      input.value = "";
      setError(prepared.error);
    } else setFile(prepared);
  }

  return (
    <div>
      <input type="hidden" name="proof" value={file?.body ?? ""} />
      <input type="hidden" name="proofName" value={file?.name ?? ""} />
      <p className="text-sm text-[#6f6b64]">Bill or transfer proof</p>
      <label className="relative mt-2 flex h-12 cursor-pointer items-center justify-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white">
        <span className="truncate">{preparing ? "Preparing the file..." : file?.name ?? "Choose a photo or PDF"}</span>
        <input
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp,image/gif"
          className="sr-only"
          onChange={(event) => onFile(event.currentTarget)}
        />
      </label>
      <p className="mt-2 text-xs leading-5 text-[#8a857c]">Optional. A photo of the bill, a transfer screenshot, or a PDF.</p>
      {error ? <p role="alert" className="mt-2 text-sm text-[#8a4032]">{error}</p> : null}
    </div>
  );
}
