// Every file the app hands out is named date first, then title ("2026-12-16 Attendance P3.csv"),
// so a folder of saved files sorts like a log.
export function datedName(date: string, title: string, ending = "") {
  const clean = title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-").replace(/\s+/g, " ").trim() || "File";
  return `${date} ${clean}${ending}`;
}

// A header may only hold plain letters, so a name in Arabic or Tamil travels in the second part.
export function nameHeader(name: string, kind: "attachment" | "inline" = "attachment") {
  const plain = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "");
  const full = encodeURIComponent(name).replace(/['()*]/g, (mark) => `%${mark.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${kind}; filename="${plain}"; filename*=UTF-8''${full}`;
}

export function nameFromHeader(header: string | null) {
  const full = /filename\*=UTF-8''([^;]+)/i.exec(header ?? "")?.[1];
  if (full) {
    try {
      return decodeURIComponent(full);
    } catch {
      // Fall through to the plain name.
    }
  }
  return /filename="?([^";]+)"?/.exec(header ?? "")?.[1] ?? null;
}
