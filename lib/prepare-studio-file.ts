"use client";

const images = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export async function prepareProofImage(file: File): Promise<{ body: string; name: string } | { error: string }> {
  if (file.type && !file.type.startsWith("image/")) return { error: "Choose a photograph or screenshot." };
  try {
    const body = await softenImage(file);
    if (body.length > 1_500_000) return { error: "This proof is heavier than the studio can hold." };
    return { body, name: file.name };
  } catch {
    return { error: "That photo could not be read." };
  }
}

export async function prepareStudioFile(file: File): Promise<{ body: string; name: string } | { error: string }> {
  if (file.type === "application/pdf") {
    if (file.size > 2_800_000) return { error: "This one is heavier than the studio can hold." };
    return { body: await readUrl(file), name: file.name };
  }
  if (!images.has(file.type)) return { error: "Choose a drawing or a photograph." };
  try {
    const body = await softenImage(file);
    if (body.length > 3_600_000) return { error: "This one is heavier than the studio can hold." };
    return { body, name: file.name };
  } catch {
    return { error: "That file could not be read." };
  }
}

function readUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("That file could not be read."));
    reader.readAsDataURL(file);
  });
}

async function softenImage(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("That file could not be read.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const fine = canvas.toDataURL("image/jpeg", 0.82);
  if (fine.length <= 3_600_000) return fine;
  return canvas.toDataURL("image/jpeg", 0.64);
}
