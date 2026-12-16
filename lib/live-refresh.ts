// Which open screen should re-read when a live table changes.
// This is routing, not a business rule: it only stops a page from reloading
// a dataset it does not show. The prefix matches site photos stored on documents
// (lib/site-photos.ts sitePhotoPrefix).

const sitePhotoPrefix = "site-photos/";

const liveTables = [
  "tasks",
  "task_updates",
  "projects",
  "project_members",
  "attendance",
  "daily_reports",
  "documents",
  "expenses",
  "client_receipts",
  "material_items",
  "material_transactions",
] as const;

export type LiveTable = (typeof liveTables)[number];

export function isLiveTable(table: string): table is LiveTable {
  return (liveTables as readonly string[]).includes(table);
}

type LiveRow = { project_id?: unknown; current_path?: unknown } | null;

function text(value: unknown) {
  return typeof value === "string" ? value : "";
}

function projectInPath(pathname: string) {
  const match = pathname.match(/^\/projects\/([0-9a-f-]{36})(?:\/|$)/i);
  return match?.[1] ?? "";
}

function isProjectDetail(pathname: string) {
  return /^\/projects\/[0-9a-f-]{36}$/i.test(pathname);
}

function attendanceProject(pathname: string) {
  const match = pathname.match(/^\/attendance\/([0-9a-f-]{36})(?:\/|$)/i);
  return match?.[1] ?? "";
}

function sameOpenProject(pathname: string, row: LiveRow) {
  const rowProject = text(row?.project_id);
  if (!rowProject) return true;
  const open = projectInPath(pathname) || attendanceProject(pathname);
  return !open || open === rowProject;
}

function under(pathname: string, root: string) {
  return pathname === root || pathname.startsWith(`${root}/`);
}

export function liveScreenNeedsRefresh(pathname: string, search: string, table: string, row: LiveRow): boolean {
  if (!isLiveTable(table) || !sameOpenProject(pathname, row)) return false;
  const params = new URLSearchParams(search);
  const tab = params.get("tab") ?? "";
  const view = params.get("view") ?? "";
  const onProject = Boolean(projectInPath(pathname));
  const projectPage = isProjectDetail(pathname);

  if (table === "attendance" || table === "daily_reports") return under(pathname, "/attendance");

  if (table === "documents") {
    const path = text(row?.current_path);
    const sitePhoto = path ? path.startsWith(sitePhotoPrefix) : null;
    const diary = pathname.startsWith("/tasks/stages/") && view === "diary";
    const updates = pathname.startsWith("/tasks/activities/") && view === "updates";
    const photos = (onProject && tab === "photos" && projectPage) || diary || updates;
    const files = under(pathname, "/resources") || (projectPage && tab === "files");
    if (sitePhoto === true) return photos;
    if (sitePhoto === false) return files;
    return photos || files;
  }

  if (table === "material_items" || table === "material_transactions") {
    return under(pathname, "/materials") || (projectPage && tab === "materials");
  }

  if (table === "tasks" || table === "task_updates") {
    return under(pathname, "/tasks") || pathname === "/projects" || onProject || pathname === "/progress";
  }

  if (table === "projects" || table === "project_members") {
    return pathname === "/" || pathname === "/progress" || pathname === "/projects" || onProject || under(pathname, "/people");
  }

  if (table === "expenses" || table === "client_receipts") {
    return under(pathname, "/finance") || (projectPage && tab === "finance");
  }

  return false;
}
