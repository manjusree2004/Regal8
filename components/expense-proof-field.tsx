"use client";

import { useState } from "react";
import { prepareProofImage } from "@/lib/prepare-studio-file";

export function ExpenseProofField() {
  const [name, setName] = useState<string | null>(null);
  const [proof, setProof] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function onFile(file: File | undefined) {
    setError(null);
    setProof("");
    setName(null);
    if (!file) return;
    const prepared = await prepareProofImage(file);
    if ("error" in prepared) {
      setError(prepared.error);
      return;
    }
    setProof(prepared.body);
    setName(prepared.name);
  }

  return (
    <div>
      <input type="hidden" name="proof" value={proof} />
      <p className="text-sm text-[#6f6b64]">Transfer proof</p>
      <label className="mt-2 flex h-12 cursor-pointer items-center justify-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white">
        <span className="truncate">{name ?? "Choose a screenshot"}</span>
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(event) => onFile(event.target.files?.[0])}
        />
      </label>
      <p className="mt-2 text-xs leading-5 text-[#8a857c]">A photograph of the transfer, from this computer or phone.</p>
      {error ? <p className="mt-2 text-sm text-[#8a4032]">{error}</p> : null}
    </div>
  );
}
