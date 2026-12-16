import { fetchAll } from "@/lib/fetch-all";
import { decodeOwnerBooks, ownerBooksDescription } from "@/lib/finance-books";
import { paidValue, type PaidRequestRow } from "@/lib/finance-ledger";
import { rpcMissing } from "@/lib/screen-summaries";
import type { createClient } from "@/lib/supabase/server";

type Client = NonNullable<Awaited<ReturnType<typeof createClient>>>;

export type FinanceExpense = {
  id: string;
  expense_date: string;
  category: string;
  total: number | null;
  description: string | null;
  receipt_path: string | null;
  project_id: string;
  approval_status: string | null;
  daily_report_id: string | null;
  created_at: string;
};

export type FinanceReceipt = {
  id: string;
  received_on: string;
  total: number | null;
  method: string;
  reference: string | null;
  project_id: string;
  created_at: string;
};

export type FinanceActivity = {
  error: string | null;
  extraByProject: Map<string, number>;
  booksByProject: Map<string, { spent: number; received: number }>;
  paidTotals: Map<string, number>;
  expenses: FinanceExpense[];
  receipts: FinanceReceipt[];
  paid: PaidRequestRow[];
  // Full transaction counts. Null means the row lists above are complete and the
  // page should count them itself.
  transactionCounts: Record<string, number> | null;
};

const empty = (error: string | null): FinanceActivity => ({
  error,
  extraByProject: new Map(),
  booksByProject: new Map(),
  paidTotals: new Map(),
  expenses: [],
  receipts: [],
  paid: [],
  transactionCounts: null,
});

type FinanceRpc = {
  extra_by_project: { project_id: string; total: number }[];
  books: { project_id: string; receipt_ref: string | null }[];
  expense_counts: { project_id: string; n: number }[];
  receipt_counts: { project_id: string; n: number }[];
  paid_counts: { project_id: string | null; n: number }[];
  paid_totals: { project_id: string | null; total: number }[];
  recent_expenses: FinanceExpense[];
  recent_receipts: FinanceReceipt[];
  recent_paid: PaidRequestRow[];
};

// Money totals and the newest visible rows. Uses finance_board() when migration 0023
// is applied, and the previous full reads until then.
export async function loadFinanceActivity(supabase: Client): Promise<FinanceActivity> {
  const { data, error } = await supabase.rpc("finance_board");
  if (!error && data) return fromRpc(data as FinanceRpc);
  if (error && !rpcMissing(error)) return empty(error.message);
  return fromRows(supabase);
}

function fromRpc(shape: FinanceRpc): FinanceActivity {
  const extraByProject = new Map<string, number>();
  for (const row of shape.extra_by_project ?? []) extraByProject.set(row.project_id, Number(row.total ?? 0));
  const booksByProject = new Map<string, { spent: number; received: number }>();
  for (const row of shape.books ?? []) {
    const books = decodeOwnerBooks(row.receipt_ref);
    if (books) booksByProject.set(row.project_id, books);
  }
  const paidTotals = new Map<string, number>();
  for (const row of shape.paid_totals ?? []) paidTotals.set(row.project_id ?? "", Number(row.total ?? 0));
  const transactionCounts: Record<string, number> = {};
  const add = (projectId: string | null, n: number) => {
    const key = projectId ?? "";
    transactionCounts[key] = (transactionCounts[key] ?? 0) + Number(n ?? 0);
  };
  for (const row of shape.expense_counts ?? []) add(row.project_id, row.n);
  for (const row of shape.receipt_counts ?? []) add(row.project_id, row.n);
  for (const row of shape.paid_counts ?? []) add(row.project_id, row.n);
  return {
    error: null,
    extraByProject,
    booksByProject,
    paidTotals,
    expenses: shape.recent_expenses ?? [],
    receipts: shape.recent_receipts ?? [],
    paid: shape.recent_paid ?? [],
    transactionCounts,
  };
}

async function fromRows(supabase: Client): Promise<FinanceActivity> {
  const [expenses, receipts, paidRequests] = await Promise.all([
    fetchAll(() => supabase.from("expenses").select("id, expense_date, category, total, description, receipt_ref, receipt_path, project_id, approval_status, daily_report_id, created_at", { count: "exact" }).order("created_at", { ascending: false }).order("id")),
    supabase.from("client_receipts").select("id, received_on, total, method, reference, project_id, created_at").order("created_at", { ascending: false }),
    fetchAll(() => supabase.from("payment_requests").select("id, code, title, amount, paid_amount, paid_on, project_id, created_at, confirmed_at").eq("status", "paid").order("created_at", { ascending: false }).order("id")),
  ]);
  const error = expenses.error?.message ?? receipts.error?.message ?? paidRequests.error?.message ?? null;
  const expenseRows = (expenses.data ?? []) as (FinanceExpense & { receipt_ref?: string | null })[];
  const extraByProject = new Map<string, number>();
  const booksByProject = new Map<string, { spent: number; received: number }>();
  for (const row of expenseRows) {
    if (row.description === ownerBooksDescription && !row.daily_report_id) {
      const books = decodeOwnerBooks(row.receipt_ref);
      if (books && !booksByProject.has(row.project_id)) booksByProject.set(row.project_id, books);
      continue;
    }
    if (row.daily_report_id || row.approval_status !== "approved") continue;
    extraByProject.set(row.project_id, (extraByProject.get(row.project_id) ?? 0) + Number(row.total ?? 0));
  }
  const paid = (paidRequests.error ? [] : paidRequests.data ?? []) as PaidRequestRow[];
  const paidTotals = new Map<string, number>();
  for (const row of paid) paidTotals.set(row.project_id ?? "", (paidTotals.get(row.project_id ?? "") ?? 0) + paidValue(row));
  return {
    error,
    extraByProject,
    booksByProject,
    paidTotals,
    expenses: expenseRows,
    receipts: (receipts.data ?? []) as FinanceReceipt[],
    paid,
    transactionCounts: null,
  };
}
