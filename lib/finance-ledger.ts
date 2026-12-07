import { ownerBooksDescription } from "@/lib/finance-books";

export type LedgerEntry = {
  id: string;
  projectId: string;
  kind: "Expense" | "Receipt";
  title: string;
  detail: string;
  date: string;
  amount: number;
  proof: boolean;
  createdAt: string;
};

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

export function buildLedger(expenses: ExpenseRow[], receipts: ReceiptRow[], names: Map<string, string>, proofIds: Set<string>): LedgerEntry[] {
  return [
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
