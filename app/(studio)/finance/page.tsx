import Link from "next/link";
import { FinanceBoard, type FinanceProject, type FinanceTransaction } from "@/components/finance-board";
import { ActionMenu, ModuleBar } from "@/components/module-nav";
import { buildLedger, newestPerProject, paidByProject, unlinkedProject, type PaidRequestRow } from "@/lib/finance-ledger";
import { decodeOwnerBooks, ownerBooksDescription } from "@/lib/finance-books";
import { money, monthBounds, todayIso } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";
import { fetchAll } from "@/lib/fetch-all";

export const dynamic = "force-dynamic";

export default async function FinancePage() {
  const session = await loadStudioSession();
  if (!session.configured) {
    return <Message title="Finance" body="Supabase is not connected. Costs will appear after the database is connected." />;
  }
  if (!session.signedIn) return <Message title="Finance" body="Sign in to open finance records." />;

  const supabase = await createClient();
  if (!supabase) return <Message title="Finance" body="Supabase is not connected." />;

  const [summary, projects, expenses, receipts, outstanding, paidRequests] = await Promise.all([
    supabase.from("project_money_summary").select("project_id, labour_cost, material_cost, equipment_cost, other_cost, expense_vat, cash_in"),
    supabase.from("projects").select("id, name, budget"),
    fetchAll(() => supabase.from("expenses").select("id, expense_date, category, total, description, receipt_ref, receipt_path, project_id, approval_status, daily_report_id, created_at", { count: "exact" }).order("created_at", { ascending: false }).order("id")),
    supabase.from("client_receipts").select("id, received_on, total, method, reference, project_id, created_at").order("created_at", { ascending: false }),
    supabase.from("payment_requests").select("id, code, title, amount, status, project_id").in("status", ["pending", "approved"]).order("created_at", { ascending: false }).limit(12),
    fetchAll(() => supabase.from("payment_requests").select("id, code, title, amount, paid_amount, paid_on, project_id, created_at, confirmed_at").eq("status", "paid").order("created_at", { ascending: false }).order("id")),
  ]);
  const paidRows = (paidRequests.error ? [] : paidRequests.data ?? []) as PaidRequestRow[];
  const paidTotals = paidByProject(paidRows);
  // Read from the same rows as the list (a separate query stopped at 1000 rows).
  const proofIds = new Set((expenses.data ?? []).filter((row) => row.receipt_path).map((row) => row.id));
  const names = new Map((projects.data ?? []).map((project) => [project.id, project.name]));
  const budgets = new Map((projects.data ?? []).map((project) => [project.id, project.budget === null || project.budget === undefined ? null : Number(project.budget)]));
  const costs = summary.data ?? [];
  const expenseRows = expenses.data ?? [];
  const receiptRows = receipts.data ?? [];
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

  const bounds = monthBounds(todayIso());
  // Totals above use every row; only the newest 40 per project go to the browser.
  const ledger = newestPerProject(buildLedger(expenseRows, receiptRows, names, proofIds, paidRows), 40);
  const transactions: FinanceTransaction[] = ledger.shown;

  return (
    <section className="space-y-4">
      <ModuleBar title="Finance" note="The owner types the budget, spend, and selling price. Profit is selling price minus spend.">
        <ActionMenu
          label="Record"
          items={[
            { href: "/finance/expense", label: "Add expense" },
            ...(session.role === "admin" ? [{ href: "/finance/payment", label: "Record client receipt" }] : []),
          ]}
        />
        {session.role !== "client_rep" ? (
          <Link href="/finance/payments" className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm shadow-sm">
            Payment requests
          </Link>
        ) : null}
        <a className="inline-flex h-11 items-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white" href={`/reports/print?from=${bounds.start}&to=${todayIso()}&back=/finance`}>Export report</a>
      </ModuleBar>
      {summary.error && expenses.error ? <p className="text-sm text-[#8a4032]">{summary.error.message}</p> : null}

      <FinanceBoard
        canEdit={session.role === "admin"}
        canDelete={session.role === "admin"}
        unlinkedSpent={paidTotals.get(unlinkedProject.id) ?? 0}
        directories={(projects.data ?? []).map((project) => ({ id: project.id, name: project.name }))}
        projects={costs.map((row) => {
          const labour = Number(row.labour_cost);
          const materials = Number(row.material_cost);
          const equipment = Number(row.equipment_cost);
          const other = Number(row.other_cost) + Number(row.expense_vat) + (extraByProject.get(row.project_id) ?? 0) + (paidTotals.get(row.project_id) ?? 0);
          const books = booksByProject.get(row.project_id);
          const project: FinanceProject = {
            id: row.project_id,
            name: names.get(row.project_id) ?? "Project",
            budget: budgets.get(row.project_id) ?? null,
            received: Number(row.cash_in),
            spent: labour + materials + equipment + other,
            bookSpent: books?.spent ?? null,
            bookReceived: books?.received ?? null,
            labour,
            materials,
            equipment,
            other,
          };
          return project;
        })}
        transactions={transactions}
        transactionCounts={ledger.counts}
        requests={outstanding.error ? [] : (outstanding.data ?? []).map((row) => ({
          id: row.id,
          label: row.title || row.code,
          amount: money(Number(row.amount)),
          status: row.status,
          href: `/finance/payments/${row.id}`,
        }))}
      />
      {outstanding.error?.message.includes("schema cache") ? null : outstanding.error ? <p className="text-sm text-[#8a4032]">{outstanding.error.message}</p> : null}
    </section>
  );
}

function Message({ title, body }: { title: string; body: string }) {
  return (
    <section>
      <h1 className="text-[32px] font-semibold tracking-[-0.03em]">{title}</h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-[#6f6b64]">{body}</p>
    </section>
  );
}
