import Link from "next/link";
import { AdminDelete } from "@/components/admin-delete";
import { ProjectStacks } from "@/components/project-stacks";
import { DataTable } from "@/components/studio-table";
import { ModuleBar } from "@/components/module-nav";
import { buildLedger, ledgerDeleteKind, ledgerProofHref, unlinkedProject, type PaidRequestRow } from "@/lib/finance-ledger";
import { money, shortDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

export default async function TransactionsPage() {
  const session = await loadStudioSession();
  if (!session.configured) return <Message title="Transactions" body="Supabase is not connected." />;
  if (!session.signedIn) return <Message title="Transactions" body="Sign in to open transactions." />;

  const supabase = await createClient();
  if (!supabase) return <Message title="Transactions" body="Supabase is not connected." />;

  const [projects, expenses, receipts, proofs, paid] = await Promise.all([
    supabase.from("projects").select("id, name").order("name"),
    supabase.from("expenses").select("id, expense_date, category, total, description, project_id, daily_report_id, created_at").order("created_at", { ascending: false }),
    supabase.from("client_receipts").select("id, received_on, total, method, project_id, created_at").order("created_at", { ascending: false }),
    supabase.from("expenses").select("id").not("receipt_path", "is", null),
    supabase.from("payment_requests").select("id, code, title, amount, paid_amount, paid_on, project_id, created_at, confirmed_at").eq("status", "paid").order("created_at", { ascending: false }),
  ]);
  const names = new Map((projects.data ?? []).map((project) => [project.id, project.name]));
  const proofIds = new Set((proofs.data ?? []).map((row) => row.id));
  const rows = buildLedger(expenses.data ?? [], receipts.data ?? [], names, proofIds, (paid.error ? [] : paid.data ?? []) as PaidRequestRow[]);
  const canDelete = session.role === "admin";
  const known = new Set((projects.data ?? []).map((project) => project.id));
  const directory = [...(projects.data ?? [])];
  for (const row of rows) {
    if (row.projectId && !known.has(row.projectId)) {
      known.add(row.projectId);
      directory.push({ id: row.projectId, name: row.detail || "Project" });
    }
  }
  if (rows.some((row) => row.projectId === unlinkedProject.id)) directory.push(unlinkedProject);

  return (
    <section className="space-y-4">
      <ModuleBar title="Transactions" note="Projects come first. Open a project to see its expenses and receipts.">
        <Link href="/finance" className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm shadow-sm">
          Finance
        </Link>
        <Link href="/finance/expense" className="inline-flex h-11 items-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white">
          Add expense
        </Link>
      </ModuleBar>
      {expenses.error ? <p className="text-sm text-[#8a4032]">{expenses.error.message}</p> : null}
      <ProjectStacks
        empty="No projects yet."
        groups={directory.map((project) => {
          const history = rows.filter((row) => row.projectId === project.id);
          return {
            id: project.id,
            name: project.name,
            count: history.length,
            note: `${history.length} ${history.length === 1 ? "transaction" : "transactions"}`,
            href: project.id ? `/projects/${project.id}?tab=finance` : "/finance/payments?box=paid",
            panel: (
              <DataTable
                columns={["Date", "Type", "Record", "Amount", "Proof", ...(canDelete ? ["Delete"] : [])]}
                empty="No expenses or client receipts on this project yet."
                rows={history.map((row) => ({
                  key: `${row.kind}-${row.id}`,
                  cells: [
                    shortDate(row.date),
                    row.kind,
                    row.title,
                    <span key="amount" className={row.kind === "Receipt" ? "font-medium text-[#2f7d57]" : "font-medium text-[#8a4032]"}>
                      {row.kind === "Receipt" ? "+" : "−"} {money(row.amount)}
                    </span>,
                    row.proof ? (
                      <a key="proof" href={ledgerProofHref(row)} className="underline-offset-4 hover:underline">Open</a>
                    ) : "—",
                    ...(canDelete ? [<AdminDelete key="delete" id={row.id} kind={ledgerDeleteKind(row)} name={row.title} />] : []),
                  ],
                }))}
              />
            ),
          };
        })}
      />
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
