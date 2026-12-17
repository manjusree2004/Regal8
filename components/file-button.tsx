"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { PdfPreview } from "@/components/pdf-preview";
import { parseCsv } from "@/lib/csv";
import { datedName, nameFromHeader } from "@/lib/file-name";
import { todayIso } from "@/lib/format";
import { giveFile } from "@/lib/give-file";

// Every export and saved document opens here first, inside the app: read it, then press Save, or
// press Back. Opening the file's own address left the iPhone home-screen app on a page with no way
// back, so nothing in REGAL 8 should link straight to a file.
const rowLimit = 200;

type Opened = { file: File; url: string; rows: string[][] | null };

export function FileButton({ href, title, className, children, "aria-label": ariaLabel }: { href: string; title?: string; className?: string; children: ReactNode; "aria-label"?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-label={ariaLabel} className={className} onClick={() => setOpen(true)}>{children}</button>
      {open ? createPortal(<FileView href={href} title={title} onClose={() => setOpen(false)} />, document.body) : null}
    </>
  );
}

function FileView({ href, title, onClose }: { href: string; title?: string; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = box.current;
    dialog?.showModal();
    const before = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = before;
      dialog?.close();
    };
  }, []);

  useEffect(() => {
    let active = true;
    let url = "";
    (async () => {
      const response = await fetch(href, { credentials: "same-origin" });
      if (!response.ok) {
        const said = await response.json().catch(() => null);
        throw new Error(typeof said?.error === "string" ? said.error : "The file could not be opened.");
      }
      const blob = await response.blob();
      const name = nameFromHeader(response.headers.get("Content-Disposition")) ?? datedName(todayIso(), title ?? "File");
      const type = blob.type.split(";")[0] || "application/octet-stream";
      const file = new File([blob], withEnding(name, type), { type });
      const rows = type === "text/csv" ? parseCsv(await blob.text()) : null;
      if (!active) return;
      url = URL.createObjectURL(file);
      setOpened({ file, url, rows });
    })().catch((caught: unknown) => {
      if (active) setError(caught instanceof Error && !(caught instanceof TypeError) ? caught.message : "The file could not be opened. Check the signal and try again.");
    });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [href, title]);

  async function save() {
    if (!opened) return;
    setBusy(true);
    setNote("");
    if ((await giveFile(opened.file)) === "failed") setNote("The phone did not open its save screen. Press Save again.");
    setBusy(false);
  }

  const type = opened?.file.type ?? "";
  const body = opened?.rows?.slice(1) ?? [];
  return (
    <dialog
      ref={box}
      aria-label={title ?? "File preview"}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      className="m-0 h-full max-h-none w-full max-w-none bg-[#f7f4ee] p-0 text-[#1c1c1a]"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-3 border-b border-[#e6e1d8] bg-white px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <button type="button" onClick={onClose} className="h-11 shrink-0 rounded-full border border-[#e6e1d8] px-4 text-sm">← Back</button>
          <p className="min-w-0 flex-1 truncate text-sm font-medium">{opened?.file.name ?? title ?? "File preview"}</p>
          <button type="button" onClick={save} disabled={!opened || busy} className="h-11 shrink-0 rounded-full bg-[#1c1c1a] px-5 text-sm text-white disabled:opacity-40">Save</button>
        </div>
        {note ? <p role="status" className="bg-[#f6e5e1] px-4 py-2 text-sm text-[#8a4032]">{note}</p> : null}
        <div className="min-h-0 flex-1 overflow-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {error ? <p role="alert" className="py-10 text-center text-sm text-[#8a4032]">{error}</p> : null}
          {!opened && !error ? <p role="status" className="py-10 text-center text-sm text-[#8a857c]">Opening the file...</p> : null}
          {opened?.rows ? (
            <>
              <p className="mb-2 text-xs text-[#8a857c]">{body.length === 0 ? "No lines in this file." : body.length > rowLimit ? `First ${rowLimit} of ${body.length} lines. The saved file has them all.` : `${body.length} ${body.length === 1 ? "line" : "lines"}`}</p>
              <div className="w-fit min-w-full overflow-hidden rounded-xl border border-[#e6e1d8] bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#f3efe7] text-xs text-[#6f6b64]">
                    <tr>{(opened.rows[0] ?? []).map((cell, at) => <th key={at} scope="col" className="whitespace-nowrap px-3 py-2.5 font-medium">{cell}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0ece6]">
                    {body.slice(0, rowLimit).map((row, line) => (
                      <tr key={line}>{row.map((cell, at) => <td key={at} className="max-w-72 whitespace-nowrap px-3 py-2.5"><span className="block truncate" title={cell}>{cell}</span></td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}
          {opened && type === "application/pdf" ? <div className="mx-auto max-w-3xl"><PdfPreview src={opened.url} /></div> : null}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {opened && type.startsWith("image/") ? <img src={opened.url} alt={opened.file.name} className="mx-auto max-h-full max-w-full rounded-xl object-contain" /> : null}
          {opened && !opened.rows && type !== "application/pdf" && !type.startsWith("image/") ? <p className="py-10 text-center text-sm text-[#6f6b64]">This kind of file has no preview. Press Save to keep it or open it in another app.</p> : null}
        </div>
      </div>
    </dialog>
  );
}

// A document's title often has no ending, and a phone cannot open a file without one.
function withEnding(name: string, type: string) {
  const ending: Record<string, string> = { "text/csv": "csv", "application/pdf": "pdf", "image/jpeg": /\.jpeg$/i.test(name) ? "jpeg" : "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx" };
  // Compared with the file's own kind, because a title such as "Plan 12.10.2026" only looks as if it has one.
  return !ending[type] || name.toLowerCase().endsWith(`.${ending[type]}`) ? name : `${name}.${ending[type]}`;
}
