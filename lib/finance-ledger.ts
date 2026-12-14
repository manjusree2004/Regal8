import { ownerBooksDescription } from "@/lib/finance-books";

export type LedgerEntry = {
  id: string;
  projectId: string;
  kind: "Expense" | "Receipt" | "Payment";
  title: string;
  detail: string;
  date: string;
  amount: number;
  proof: boolean;
  createdAt: string;
  href?: string;
};

// A payment request marked paid is money that left the studio: it is listed with the expenses
// and counted in spend. Its proof is the screenshot on the request page.
export type PaidRequestRow = {
  id: string;
  code: string;
  title: string | null;
  amount: number | null;
  paid_amount: number | null;
  paid_on: string | null;
  project_id: string | null;
  created_at: string;
  confirmed_at?: string | null;
};

export const unlinkedProject = { id: "", name: "Not linked to a project" };

export const paidValue = (row: PaidRequestRow) => Number(row.paid_amount ?? row.amount ?? 0);

export function paidByProject(rows: PaidRequestRow[]) {
  const totals = new Map<string, number>();
  for (const row of rows) totals.set(row.project_id ?? "", (totals.get(row.project_id ?? "") ?? 0) + paidValue(row));
  return totals;
}

export function ledgerProofHref(row: { kind: string; id: string; href?: string }) {
  return row.href ?? `/finance/proof/${row.id}`;
}

export function ledgerDeleteKind(row: { kind: string }) {
  return row.kind === "Receipt" ? "receipt" : row.kind === "Payment" ? "payment" : "expense";
}

type ExpenseRow = {
  id: string;
  expense_date: string;
  category: string;
  total: number | null;
  description: string | null;
  project_id: string;
  daily_report_id: string | null;
  created_at: string;
};

type ReceiptRow = {
  id: string;
  received_on: string;
  total: number | null;
  method: string;
  project_id: string;
  created_at: string;
};

// The newest `limit` entries of each project (entries come newest first from buildLedger), and
// how many each project has in all. Keeps the page small when a project has thousands of rows;
// the project's own finance tab lists everything.
export function newestPerProject<T extends { projectId: string }>(entries: T[], limit: number) {
  const counts: Record<string, number> = {};
  const shown: T[] = [];
  for (const entry of entries) {
    const seen = counts[entry.projectId] ?? 0;
    counts[entry.projectId] = seen + 1;
    if (seen < limit) shown.push(entry);
  }
  return { shown, counts };
}

export function buildLedger(expenses: ExpenseRow[], receipts: ReceiptRow[], names: Map<string, string>, proofIds: Set<string>, paid: PaidRequestRow[] = []): LedgerEntry[] {
  return [
    ...paid.map((row) => ({
      id: row.id,
      projectId: row.project_id ?? unlinkedProject.id,
      kind: "Payment" as const,
      title: `${row.code} · ${row.title?.trim() || "Payment request"}`,
      detail: row.project_id ? names.get(row.project_id) ?? "Project" : unlinkedProject.name,
      date: row.paid_on ?? row.created_at.slice(0, 10),
      amount: paidValue(row),
      proof: true,
      createdAt: row.confirmed_at ?? row.created_at,
      href: `/finance/payments/${row.id}`,
    })),
    ...expenses
      .filter((row) => row.description !== ownerBooksDescription)
      .map((row) => ({
        id: row.id,
        projectId: row.project_id,
        kind: "Expense" as const,
        title: row.description?.trim() || row.category,
        detail: names.get(row.project_id) ?? "Project",
        date: row.expense_date,
        amount: Number(row.total ?? 0),
        proof: proofIds.has(row.id),
        createdAt: row.created_at,
      })),
    ...receipts.map((row) => ({
      id: row.id,
      projectId: row.project_id,
      kind: "Receipt" as const,
      title: `Client receipt · ${row.method}`,
      detail: names.get(row.project_id) ?? "Project",
      date: row.received_on,
      amount: Number(row.total ?? 0),
      proof: false,
      createdAt: row.created_at,
    })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
