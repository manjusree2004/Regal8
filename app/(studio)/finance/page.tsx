import Link from "next/link";
import { FinanceBoard, type FinanceProject, type FinanceTransaction } from "@/components/finance-board";
import { ActionMenu, ModuleBar } from "@/components/module-nav";
import { buildLedger, newestPerProject, unlinkedProject } from "@/lib/finance-ledger";
import { loadFinanceActivity } from "@/lib/finance-board";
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

  const [summary, projects, activity, outstanding] = await Promise.all([
    supabase.from("project_money_summary").select("project_id, labour_cost, material_cost, equipment_cost, other_cost, expense_vat, cash_in"),
    supabase.from("projects").select("id, name, budget"),
    loadFinanceActivity(supabase),
    supabase.from("payment_requests").select("id, code, title, amount, status, project_id").in("status", ["pending", "approved"]).order("created_at", { ascending: false }).limit(12),
  ]);
  const paidTotals = activity.paidTotals;
  const proofIds = new Set(activity.expenses.filter((row) => row.receipt_path).map((row) => row.id));
  const names = new Map((projects.data ?? []).map((project) => [project.id, project.name]));
  const budgets = new Map((projects.data ?? []).map((project) => [project.id, project.budget === null || project.budget === undefined ? null : Number(project.budget)]));
  const costs = summary.data ?? [];
  const extraByProject = activity.extraByProject;
  const booksByProject = activity.booksByProject;

  const bounds = monthBounds(todayIso());
  // Totals above use every row; only the newest 40 per project go to the browser.
  const ledger = newestPerProject(buildLedger(activity.expenses, activity.receipts, names, proofIds, activity.paid), 40);
  const transactions: FinanceTransaction[] = ledger.shown;
  const transactionCounts = activity.transactionCounts ?? ledger.counts;

  return (
    <section className="space-y-4">
      <ModuleBar title="Finance" note="The owner types the budget, spend, and selling price. Profit is selling price minus spend.">
        {session.role === "admin" ? (
          <ActionMenu
            label="Record"
            items={[
              { href: "/finance/expense", label: "Add expense" },
              { href: "/finance/payment", label: "Record client receipt" },
            ]}
          />
        ) : null}
        {session.role !== "client_rep" ? (
          <Link href="/finance/payments" className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm shadow-sm">
            Payment requests
          </Link>
        ) : null}
        <a className="inline-flex h-11 items-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white" href={`/reports/print?from=${bounds.start}&to=${todayIso()}&back=/finance`}>Export report</a>
      </ModuleBar>
      {activity.error ? <p className="text-sm text-[#8a4032]">{activity.error}</p> : summary.error ? <p className="text-sm text-[#8a4032]">{summary.error.message}</p> : null}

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
        transactionCounts={transactionCounts}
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
