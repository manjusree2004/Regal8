// Hands a file to the person. On a phone that is the share sheet (Save to Files, WhatsApp, Mail...),
// so the home-screen app stays where it was; on a computer it is a normal download.
function onPhone() {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod|Android/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export async function giveFile(file: File): Promise<"done" | "failed"> {
  if (onPhone() && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    try {
      // Files only: on iPhone a title given with the file is saved as an extra text file.
      await navigator.share({ files: [file] });
      return "done";
    } catch (caught) {
      // Closing the share sheet is a choice, not a failure.
      return caught instanceof DOMException && caught.name === "AbortError" ? "done" : "failed";
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "done";
}
