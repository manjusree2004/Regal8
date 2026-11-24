import Link from "next/link";
import { FinanceBoard, type FinanceProject, type FinanceTransaction } from "@/components/finance-board";
import { money, monthBounds, todayIso } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

export default async function FinancePage() {
  const session = await loadStudioSession();
  if (!session.configured) {
    return <Message title="Finance" body="Supabase is not connected. Costs will appear after the database is connected." />;
  }
  if (!session.signedIn) return <Message title="Finance" body="Sign in to open finance records." />;

  const supabase = await createClient();
  if (!supabase) return <Message title="Finance" body="Supabase is not connected." />;

  const [summary, projects, expenses, receipts, outstanding] = await Promise.all([
    supabase.from("project_money_summary").select("project_id, labour_cost, material_cost, equipment_cost, other_cost, expense_vat, cash_in"),
    supabase.from("projects").select("id, name, budget"),
    supabase.from("expenses").select("id, expense_date, category, total, description, project_id, approval_status, daily_report_id").order("expense_date", { ascending: false }),
    supabase.from("client_receipts").select("id, received_on, total, method, reference, project_id").order("received_on", { ascending: false }).limit(12),
    supabase.from("payment_requests").select("id, code, title, amount, status, project_id").in("status", ["pending", "approved"]).order("created_at", { ascending: false }).limit(12),
  ]);
  const names = new Map((projects.data ?? []).map((project) => [project.id, project.name]));
  const budgets = new Map((projects.data ?? []).map((project) => [project.id, project.budget === null || project.budget === undefined ? null : Number(project.budget)]));
  const costs = summary.data ?? [];
  const expenseRows = expenses.data ?? [];
  const receiptRows = receipts.data ?? [];
  const extraByProject = new Map<string, number>();
  for (const row of expenseRows) {
    if (row.daily_report_id || row.approval_status !== "approved") continue;
    extraByProject.set(row.project_id, (extraByProject.get(row.project_id) ?? 0) + Number(row.total ?? 0));
  }

  const bounds = monthBounds(todayIso());
  const transactions: FinanceTransaction[] = [
    ...expenseRows.map((row) => ({
      id: row.id,
      kind: "Expense" as const,
      title: row.description?.trim() || row.category,
      detail: names.get(row.project_id) ?? "Project",
      date: row.expense_date,
      amount: Number(row.total ?? 0),
    })),
    ...receiptRows.map((row) => ({
      id: row.id,
      kind: "Receipt" as const,
      title: `Client receipt · ${row.method}`,
      detail: names.get(row.project_id) ?? "Project",
      date: row.received_on,
      amount: Number(row.total ?? 0),
    })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Finance</h1>
          <p className="mt-1 text-sm text-[#6f6b64]">Project finances, expenses, and payments from saved records.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/finance/expense" className="rounded-full border border-[#e6e1d8] bg-white px-4 py-2 text-sm">Add expense</Link>
          {session.role === "admin" ? <Link href="/finance/payment" className="rounded-full border border-[#e6e1d8] bg-white px-4 py-2 text-sm">Record client receipt</Link> : null}
          <a className="rounded-full bg-[#1c1c1a] px-4 py-2 text-sm text-white" href={`/reports/pdf?from=${bounds.start}&to=${todayIso()}`}>Export report</a>
        </div>
      </div>
      <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="Finance">
        <a href="#finance-overview" className="shrink-0 rounded-full bg-[#1c1c1a] px-4 py-2 text-sm text-white">Overview</a>
        <a href="#project-ledger" className="shrink-0 rounded-full border border-[#e6e1d8] bg-white px-4 py-2 text-sm">Project finances</a>
        <Link href="/finance/expense" className="shrink-0 rounded-full border border-[#e6e1d8] bg-white px-4 py-2 text-sm">Expenses</Link>
        {session.role === "admin" ? <Link href="/finance/payment" className="shrink-0 rounded-full border border-[#e6e1d8] bg-white px-4 py-2 text-sm">Payments</Link> : null}
        {session.role !== "client_rep" ? <Link href="/finance/payments" className="shrink-0 rounded-full border border-[#e6e1d8] bg-white px-4 py-2 text-sm">Payment requests</Link> : null}
        <a href="#transactions" className="shrink-0 rounded-full border border-[#e6e1d8] bg-white px-4 py-2 text-sm">History</a>
      </nav>
      {summary.error && expenses.error ? <p className="text-sm text-[#8a4032]">{summary.error.message}</p> : null}

      <FinanceBoard
        projects={costs.map((row) => {
          const labour = Number(row.labour_cost);
          const materials = Number(row.material_cost);
          const equipment = Number(row.equipment_cost);
          const other = Number(row.other_cost) + Number(row.expense_vat) + (extraByProject.get(row.project_id) ?? 0);
          const project: FinanceProject = {
            id: row.project_id,
            name: names.get(row.project_id) ?? "Project",
            budget: budgets.get(row.project_id) ?? null,
            received: Number(row.cash_in),
            spent: labour + materials + equipment + other,
            labour,
            materials,
            equipment,
            other,
          };
          return project;
        })}
        transactions={transactions}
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
