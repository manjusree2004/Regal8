"use client";

import { useState, type ReactNode } from "react";
import { nameFromHeader } from "@/lib/file-name";

// On a phone, opening a PDF or CSV link shows the file with no Save button, and inside the
// home-screen app there is no way back to REGAL 8. So on phones this fetches the file and
// hands it to the phone's own share sheet (Save to Files, WhatsApp, Mail, Drive...), and the
// app stays where it was. Computers keep the normal download.
function onPhone() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod|Android/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function SaveFileLink({
  href,
  className,
  children,
  compact = false,
  "aria-label": ariaLabel,
}: {
  href: string;
  className?: string;
  children: ReactNode;
  compact?: boolean;
  "aria-label"?: string;
}) {
  const [state, setState] = useState<"idle" | "busy" | "ready" | "error">("idle");
  const [file, setFile] = useState<File | null>(null);

  async function share(next: File) {
    try {
      // Files only: on iPhone a title given with the file is saved as an extra text file.
      await navigator.share({ files: [next] });
      setFile(null);
      setState("idle");
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === "AbortError") {
        // The person closed the share sheet: nothing to report.
        setFile(null);
        setState("idle");
      } else {
        // Usually the phone wants a fresh tap before it opens the share sheet. The file is
        // ready, so the next tap opens it at once.
        setState("ready");
      }
    }
  }

  const text =
    state === "busy" ? (compact ? "..." : "Preparing...") :
    state === "ready" ? (compact ? "Save" : "Tap to save") :
    state === "error" ? (compact ? "!" : "Try again") :
    children;

  return (
    <a
      href={href}
      aria-label={ariaLabel}
      className={className}
      onClick={async (event) => {
        if (!onPhone()) return;
        event.preventDefault();
        if (state === "busy") return;
        if (file) {
          await share(file);
          return;
        }
        setState("busy");
        try {
          const response = await fetch(href, { credentials: "same-origin" });
          if (!response.ok) throw new Error("The file was not made.");
          const blob = await response.blob();
          const name = nameFromHeader(response.headers.get("Content-Disposition")) ?? "Report";
          const next = new File([blob], name, { type: blob.type || "application/octet-stream" });
          if (typeof navigator.canShare === "function" && navigator.canShare({ files: [next] })) {
            setFile(next);
            await share(next);
          } else {
            download(next);
            setState("idle");
          }
        } catch {
          setState("error");
        }
      }}
    >
      {text}
    </a>
  );
}
