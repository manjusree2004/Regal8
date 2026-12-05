"use client";

import { useState } from "react";

// The bill, receipt or invoice for an expense: a photo or a PDF, optional. Phone photos are
// often 3-6 MB, more than one save can carry, so a photo is shrunk on the phone to a clear
// 2000 px JPEG (usually under 0.5 MB) before it is sent. PDFs are sent as they are, up to 4 MB.
const MAX_BYTES = 4 * 1024 * 1024;

async function shrinkPhoto(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
  if (!blob || blob.size >= file.size) return file;
  const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
  return new File([blob], name, { type: "image/jpeg" });
}

export function ExpenseFileField() {
  const [text, setText] = useState("Attach bill or receipt (photo or PDF)");
  const [problem, setProblem] = useState<string | null>(null);

  return (
    <div>
      <label className="flex min-h-12 cursor-pointer items-center justify-center rounded-full border border-dashed border-[#cfc8bb] px-4 py-2 text-center text-sm text-[#1c1c1a]">
        <span className="truncate">{text}</span>
        <input
          name="document"
          type="file"
          accept="image/*,application/pdf"
          className="sr-only"
          onChange={async (event) => {
            const input = event.currentTarget;
            const chosen = input.files?.[0];
            setProblem(null);
            if (!chosen) {
              setText("Attach bill or receipt (photo or PDF)");
              return;
            }
            setText("Preparing " + chosen.name + "...");
            const ready = await shrinkPhoto(chosen);
            if (ready.size > MAX_BYTES) {
              input.value = "";
              setText("Attach bill or receipt (photo or PDF)");
              setProblem("That file is over 4 MB. Choose a smaller PDF or a photo.");
              return;
            }
            if (ready !== chosen) {
              const swap = new DataTransfer();
              swap.items.add(ready);
              input.files = swap.files;
            }
            setText(ready.name);
          }}
        />
      </label>
      {problem ? <p className="mt-2 text-sm text-[#8a4032]">{problem}</p> : null}
    </div>
  );
}
