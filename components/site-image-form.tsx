"use client";

import { useState } from "react";
import { setProjectCover } from "@/app/actions/records";

export function SiteImageForm({ projectId, hasImage }: { projectId: string; hasImage: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  async function onFile(file: File | undefined) {
    setError(null);
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Choose a photo.");
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("This photo could not be prepared.");
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const cover = canvas.toDataURL("image/jpeg", 0.72);
      if (cover.length > 900_000) throw new Error("That photo is too large. Choose a smaller one.");
      setFileName(file.name);
      setPreview(cover);
    } catch (reason) {
      setFileName(null);
      setPreview(null);
      setError(reason instanceof Error ? reason.message : "That photo could not be prepared.");
    }
  }

  return (
    <form
      className="mt-4 space-y-3"
      action={async (formData) => {
        setPending(true);
        const result = await setProjectCover(formData);
        setPending(false);
        setError(result?.error ?? null);
      }}
    >
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="cover" value={preview ?? ""} />
      <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl bg-[#1c1c1a] px-4 py-6 text-center text-white">
        <span className="text-sm font-medium">{fileName ?? "Upload site image"}</span>
        <span className="text-xs text-[#d9d4cc]">{preview ? "Ready to save" : "Choose a photo from this device"}</span>
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(event) => onFile(event.target.files?.[0])}
        />
      </label>
      {preview ? <img src={preview} alt="" className="h-40 w-full rounded-2xl object-cover" /> : null}
      {error ? <p className="text-sm text-[#8a4032]">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button disabled={pending || !preview} className="h-10 rounded-full bg-[#c4a574] px-4 text-sm font-medium text-[#1c1c1a] disabled:opacity-40">
          {pending ? "Saving..." : "Save site image"}
        </button>
        {hasImage ? (
          <button
            type="button"
            disabled={pending}
            className="h-10 rounded-full border border-[#e6e1d8] px-4 text-sm"
            onClick={async () => {
              const formData = new FormData();
              formData.set("projectId", projectId);
              formData.set("cover", "");
              setPending(true);
              const result = await setProjectCover(formData);
              setPending(false);
              setError(result?.error ?? null);
            }}
          >
            Remove image
          </button>
        ) : null}
      </div>
    </form>
  );
}
