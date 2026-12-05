"use client";

import { useEffect, useRef, useState } from "react";

// Draws the real exported PDF, page by page, inside the app: the same file Save PDF gives.
// Phones (iPhone Safari above all) show only the first page of a PDF in a frame, so the pages
// are drawn with pdf.js instead. The legacy build also runs on older iPhones. The worker file
// sits in /public with the version in its name; it must match the pinned pdfjs-dist version.
const WORKER = "/pdfjs/pdf.worker-4.10.38.min.mjs";

export function PdfPreview({ src }: { src: string }) {
  const holder = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [pages, setPages] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const box = holder.current;
    if (!box) return;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = WORKER;
        const doc = await pdfjs.getDocument({ url: src, withCredentials: true }).promise;
        if (cancelled) return;
        box.replaceChildren();
        const width = box.clientWidth || 360;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        for (let number = 1; number <= doc.numPages; number += 1) {
          const page = await doc.getPage(number);
          if (cancelled) return;
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: (width / base.width) * ratio });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.style.width = "100%";
          canvas.style.height = "auto";
          canvas.className = "block rounded-lg bg-white shadow-[0_6px_24px_rgba(28,28,26,0.14)]";
          canvas.setAttribute("aria-label", `Page ${number} of ${doc.numPages}`);
          box.appendChild(canvas);
          const context = canvas.getContext("2d");
          if (context) await page.render({ canvasContext: context, viewport }).promise;
        }
        if (!cancelled) {
          setPages(doc.numPages);
          setState("ready");
        }
      } catch {
        if (!cancelled) setState("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [src]);

  return (
    <div>
      {state === "loading" ? <p className="py-10 text-center text-sm text-[#8a857c]">Making the PDF preview...</p> : null}
      {state === "error" ? (
        <p className="py-10 text-center text-sm text-[#8a4032]">The preview did not load. Save PDF still gives the full file.</p>
      ) : null}
      {state === "ready" ? <p className="mb-2 text-xs text-[#8a857c]">{pages === 1 ? "1 page" : `${pages} pages`} · exactly what Save PDF gives</p> : null}
      <div ref={holder} className="space-y-3" />
    </div>
  );
}
