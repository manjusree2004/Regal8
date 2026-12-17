"use client";

import { useState } from "react";
import Link from "@/components/intent-link";
import { FileButton } from "@/components/file-button";
import { saveProjectBooks } from "@/app/actions/records";
import { AdminDelete } from "@/components/admin-delete";
import { ledgerDeleteKind, ledgerProofHref } from "@/lib/finance-ledger";
import { SaveButton } from "@/components/save-button";
import { OverviewBars } from "@/components/overview-bars";
import { FoldArrow, ProjectStacks } from "@/components/project-stacks";
import { money, shortDate } from "@/lib/format";

export type FinanceProject = {
  id: string;
  name: string;
  budget: number | null;
  received: number;
  spent: number;
  bookSpent: number | null;
  bookReceived: number | null;
  labour: number;
  materials: number;
  equipment: number;
  other: number;
};

export type FinanceTransaction = {
  id: string;
  projectId: string;
  kind: "Expense" | "Receipt" | "Payment";
  title: string;
  detail: string;
  date: string;
  amount: number;
  proof?: boolean;
  href?: string;
};

export type FinanceRequest = {
  id: string;
  label: string;
  amount: string;
  status: string;
  href: string;
};

type Draft = {
  budget: string;
  spent: string;
  received: string;
  savedBudget: string;
  savedSpent: string;
  savedReceived: string;
};

function plain(value: number) {
  return value.toFixed(2);
}

function opening(project: FinanceProject): Draft {
  const budget = project.budget === null ? "" : plain(project.budget);
  const spent = plain(project.bookSpent ?? project.spent);
  const received = plain(project.bookReceived ?? project.received);
  return { budget, spent, received, savedBudget: budget, savedSpent: spent, savedReceived: received };
}

function readBudget(value: string | undefined, fallback: number | null) {
  if (value === undefined) return fallback;
  if (value.trim() === "") return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : fallback;
}

function readAmount(value: string | undefined, fallback: number) {
  if (value === undefined) return fallback;
  if (value.trim() === "") return 0;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : fallback;
}

export function FinanceBoard({
  projects,
  directories,
  transactions,
  transactionCounts,
  requests,
  canEdit,
  canDelete = false,
  unlinkedSpent = 0,
}: {
  projects: FinanceProject[];
  directories: { id: string; name: string }[];
  transactions: FinanceTransaction[];
  transactionCounts?: Record<string, number>;
  requests: FinanceRequest[];
  canEdit: boolean;
  canDelete?: boolean;
  /** Paid payment requests with no project: they count in the studio's total spend. */
  unlinkedSpent?: number;
}) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => Object.fromEntries(projects.map((project) => [project.id, opening(project)])));
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);

  const [focus, setFocus] = useState("all");
  const [historyOpen, setHistoryOpen] = useState(false);
  const namedProjects = new Map(directories.map((project) => [project.id, project.name]));
  for (const row of transactions) {
    if (!namedProjects.has(row.projectId)) namedProjects.set(row.projectId, row.detail || "Project");
  }
  const historyGroups = [...namedProjects.entries()].map(([id, name]) => {
    const rows = transactions.filter((row) => row.projectId === id);
    const total = transactionCounts?.[id] ?? rows.length;
    const more = total - rows.length;
    return {
      id,
      name,
      count: total,
      note: `${total} ${total === 1 ? "transaction" : "transactions"}`,
      href: id ? `/projects/${id}?tab=finance` : "/finance/payments?box=paid",
      panel: rows.length === 0 ? (
        <p className="text-sm text-[#8a857c]">No expenses or client receipts on this project yet.</p>
      ) : (
        <ul className="max-h-96 divide-y divide-[#f0ece6] overflow-y-auto rounded-2xl border border-[#e6e1d8] bg-white">
          {rows.map((row) => (
            <li key={`${row.kind}-${row.id}`} className="flex items-center gap-3 px-3 py-3">
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-semibold ${row.kind === "Receipt" ? "bg-[#e7f6ee] text-[#2f7d57]" : "bg-[#f7f4ee] text-[#8a4032]"}`}>
                {row.kind === "Receipt" ? "+" : "−"}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{row.title}</p>
                <p className="truncate text-xs text-[#8a857c]">{shortDate(row.date)}</p>
              </div>
              {row.proof && row.href ? (
                <Link href={row.href} className="shrink-0 text-xs text-[#6f6b64] underline-offset-4 hover:underline">Proof</Link>
              ) : row.proof ? (
                <FileButton href={ledgerProofHref(row)} title={`Bill ${row.title}`} className="shrink-0 text-xs text-[#6f6b64] underline-offset-4 hover:underline">Proof</FileButton>
              ) : null}
              <span className={`shrink-0 text-sm font-semibold ${row.kind === "Receipt" ? "text-[#2f7d57]" : "text-[#8a4032]"}`}>
                {row.kind === "Receipt" ? "+" : "−"} {money(row.amount)}
              </span>
              {canDelete ? (
                <AdminDelete id={row.id} kind={ledgerDeleteKind(row)} name={row.title} />
              ) : null}
            </li>
          ))}
          {more > 0 ? (
            <li className="px-3 py-3 text-sm">
              <Link href={id ? `/projects/${id}?tab=finance` : "/finance/payments?box=paid"} className="text-[#6f6b64] underline-offset-4 hover:underline">
                Latest {rows.length} shown. Open the project for all {total}.
              </Link>
            </li>
          ) : null}
        </ul>
      ),
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
  const rows = projects.map((project) => {
    const draft = drafts[project.id] ?? opening(project);
    const budget = readBudget(draft.budget, project.budget);
    const spent = readAmount(draft.spent, project.bookSpent ?? project.spent);
    const received = readAmount(draft.received, project.bookReceived ?? project.received);
    return {
      project,
      draft,
      budget,
      spent,
      received,
      balance: received - spent,
      dirty: draft.budget !== draft.savedBudget || draft.spent !== draft.savedSpent || draft.received !== draft.savedReceived,
    };
  });
  const spent = rows.reduce((sum, row) => sum + row.spent, 0) + unlinkedSpent;
  const received = rows.reduce((sum, row) => sum + row.received, 0);
  const balance = received - spent;
  const budgeted = rows.reduce((sum, row) => sum + (row.budget ?? 0), 0);
  const hasBudget = rows.some((row) => row.budget !== null);
  const pending = hasBudget ? Math.max(budgeted - received, 0) : null;
  const chosen = focus === "all" ? null : rows.find((row) => row.project.id === focus) ?? null;
  const chartBudget = chosen ? chosen.budget ?? 0 : budgeted;
  const chartReceived = chosen ? chosen.received : received;
  const chartSpent = chosen ? chosen.spent : spent;
  const chartRemaining = Math.max(chartBudget - chartSpent, 0);
  const pendingRequests = requests.filter((row) => row.status === "pending");
  const approvedRequests = requests.filter((row) => row.status === "approved");
  const scale = Math.max(spent, received, 1);

  function edit(projectId: string, field: "budget" | "spent" | "received", value: string) {
    setSavedId(null);
    setDrafts((current) => {
      const project = projects.find((item) => item.id === projectId);
      const draft = current[projectId] ?? (project ? opening(project) : { budget: "", spent: "0.00", received: "0.00", savedBudget: "", savedSpent: "0.00", savedReceived: "0.00" });
      return { ...current, [projectId]: { ...draft, [field]: value } };
    });
  }

  async function save(projectId: string) {
    const draft = drafts[projectId];
    if (!draft) return;
    setPendingId(projectId);
    setError(null);
    const formData = new FormData();
    formData.set("projectId", projectId);
    formData.set("budget", draft.budget);
    formData.set("spent", draft.spent);
    formData.set("received", draft.received);
    const result = await saveProjectBooks(formData);
    setPendingId(null);
    if (result?.error) {
      setError(result.error);
      return;
    }
    setDrafts((current) => ({
      ...current,
      [projectId]: {
        ...current[projectId],
        savedBudget: current[projectId].budget,
        savedSpent: current[projectId].spent,
        savedReceived: current[projectId].received,
      },
    }));
    setSavedId(projectId);
  }

  return (
    <div className="space-y-4">
      <article className="overflow-hidden rounded-[22px] border border-[#e6e1d8] bg-white">
        <div className="grid gap-0 lg:grid-cols-[minmax(0,1.3fr)_minmax(280px,0.9fr)]">
          <div className="bg-[#1c1c1a] px-5 py-6 text-white sm:px-7">
            <p className="text-xs tracking-[0.16em] text-white/60">PROFIT</p>
            <p className={`mt-3 text-4xl font-semibold tracking-[-0.04em] sm:text-5xl ${balance < 0 ? "text-[#f0b2a6]" : "text-white"}`}>{money(balance)}</p>
            <p className="mt-3 max-w-md text-sm leading-6 text-white/70">Selling price minus spend. This updates as the figures change.</p>
            <div className="mt-6 space-y-3">
              <Meter label="Selling price" value={received} width={(received / scale) * 100} bar="bg-[#8fbf9b]" />
              <Meter label="Spent" value={spent} width={(spent / scale) * 100} bar="bg-[#f0d9a0]" />
            </div>
          </div>
          <div className="grid grid-cols-2 bg-[#f7f4ee]">
            <Summary label="Spent" value={money(spent)} />
            <Summary label="Selling price" value={money(received)} />
            <Summary label="Still to collect" value={pending === null ? "No budget set" : money(pending)} />
            <Summary label="Projects" value={String(projects.length)} />
          </div>
        </div>
      </article>

      <article id="project-ledger" className="scroll-mt-24 overflow-hidden rounded-[22px] border border-[#e6e1d8] bg-white">
        <div className="border-b border-[#f0ece6] px-5 py-4">
          <h2 className="text-lg font-semibold">Projects</h2>
          <p className="mt-1 text-sm text-[#6f6b64]">
            {canEdit
              ? "Type the budget, spend, and selling price for each project, then save. Profit is calculated and cannot be typed."
              : "Budget, spend, selling price, and the calculated profit for each project."}
          </p>
        </div>
        {error ? <p className="px-5 pt-4 text-sm text-[#8a4032]">{error}</p> : null}
        {projects.length === 0 ? (
          <p className="px-5 py-8 text-sm text-[#8a857c]">No projects are visible on this account.</p>
        ) : (
          <>
          {/* Phones and tablets: one card per project. The 920 px table below needed sideways
              scrolling to reach the Spent / Received fields on small screens. */}
          <ul className="divide-y divide-[#f0ece6] lg:hidden">
            {rows.map(({ project, draft, balance: rowBalance, dirty }) => (
              <li key={project.id} className="space-y-3 px-5 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/projects/${project.id}?tab=finance`} className="font-medium underline-offset-4 hover:underline">{project.name}</Link>
                    <p className="mt-1 text-xs text-[#8a857c]">
                      {project.bookSpent !== null || project.bookReceived !== null ? "Entered by the owner" : "From site records"}
                      {project.budget === null ? "" : ` · Budget ${money(project.budget)}`}
                    </p>
                  </div>
                  <p className={`shrink-0 text-right font-semibold ${rowBalance < 0 ? "text-[#8a4032]" : "text-[#2f7d57]"}`}>
                    <span className="block text-xs font-normal text-[#8a857c]">Profit</span>
                    {money(rowBalance)}
                  </p>
                </div>
                <dl className="grid grid-cols-3 gap-2 text-xs">
                  <div><dt className="text-[#8a857c]">Labour</dt><dd className="mt-0.5 text-sm">{money(project.labour)}</dd></div>
                  <div><dt className="text-[#8a857c]">Materials</dt><dd className="mt-0.5 text-sm">{money(project.materials)}</dd></div>
                  <div><dt className="text-[#8a857c]">Other</dt><dd className="mt-0.5 text-sm">{money(project.other + project.equipment)}</dd></div>
                </dl>
                {canEdit ? (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="mb-1 text-xs text-[#8a857c]">Spent</p>
                      <AmountField label={`Spend for ${project.name}`} value={draft.spent} onChange={(value) => edit(project.id, "spent", value)} />
                    </div>
                    <div>
                      <p className="mb-1 text-xs text-[#8a857c]">Selling price</p>
                      <AmountField label={`Selling price for ${project.name}`} value={draft.received} onChange={(value) => edit(project.id, "received", value)} />
                    </div>
                  </div>
                ) : (
                  <dl className="grid grid-cols-2 gap-2 text-xs">
                    <div><dt className="text-[#8a857c]">Spent</dt><dd className="mt-0.5 text-sm font-medium">{money(project.bookSpent ?? project.spent)}</dd></div>
                    <div><dt className="text-[#8a857c]">Selling price</dt><dd className="mt-0.5 text-sm">{money(project.bookReceived ?? project.received)}</dd></div>
                  </dl>
                )}
                {canEdit && dirty ? (
                  <button
                    type="button"
                    disabled={pendingId === project.id}
                    onClick={() => save(project.id)}
                    className="h-11 w-full rounded-full bg-[#1c1c1a] px-4 text-sm text-white disabled:opacity-60"
                  >
                    {pendingId === project.id ? "Saving..." : "Save"}
                  </button>
                ) : canEdit && savedId === project.id ? (
                  <p className="text-xs text-[#8a857c]">Saved</p>
                ) : null}
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[920px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#f0ece6] text-xs tracking-[0.06em] text-[#8a857c]">
                  <th className="px-5 py-3 font-medium">Project</th>
                  <th className="px-3 py-3 text-right font-medium">Budget</th>
                  <th className="px-3 py-3 text-right font-medium">Labour</th>
                  <th className="px-3 py-3 text-right font-medium">Materials</th>
                  <th className="px-3 py-3 text-right font-medium">Other</th>
                  <th className="px-3 py-3 text-right font-medium">Spent</th>
                  <th className="px-3 py-3 text-right font-medium">Selling price</th>
                  <th className="px-3 py-3 text-right font-medium">Profit</th>
                  {canEdit ? <th className="px-5 py-3 font-medium" /> : null}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ project, draft, balance: rowBalance, dirty }) => (
                  <tr key={project.id} className="border-b border-[#f0ece6] last:border-b-0">
                    <td className="px-5 py-3">
                      <Link href={`/projects/${project.id}?tab=finance`} className="font-medium underline-offset-4 hover:underline">{project.name}</Link>
                      {project.bookSpent !== null || project.bookReceived !== null ? (
                        <p className="mt-1 text-xs text-[#8a857c]">Entered by the owner</p>
                      ) : (
                        <p className="mt-1 text-xs text-[#8a857c]">From site records</p>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right">
                      {canEdit ? (
                        <AmountField className="ml-auto max-w-[9.5rem]" label={`Budget for ${project.name}`} value={draft.budget} onChange={(value) => edit(project.id, "budget", value)} />
                      ) : (
                        <span className="text-[#6f6b64]">{project.budget === null ? "—" : money(project.budget)}</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right">{money(project.labour)}</td>
                    <td className="px-3 py-3 text-right">{money(project.materials)}</td>
                    <td className="px-3 py-3 text-right">{money(project.other + project.equipment)}</td>
                    <td className="px-3 py-3 text-right">
                      {canEdit ? (
                        <AmountField className="ml-auto max-w-[9.5rem]" label={`Spend for ${project.name}`} value={draft.spent} onChange={(value) => edit(project.id, "spent", value)} />
                      ) : (
                        <span className="font-medium">{money(project.bookSpent ?? project.spent)}</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right">
                      {canEdit ? (
                        <AmountField className="ml-auto max-w-[9.5rem]" label={`Selling price for ${project.name}`} value={draft.received} onChange={(value) => edit(project.id, "received", value)} />
                      ) : (
                        money(project.bookReceived ?? project.received)
                      )}
                    </td>
                    <td className={`px-3 py-3 text-right font-semibold ${rowBalance < 0 ? "text-[#8a4032]" : "text-[#2f7d57]"}`}>{money(rowBalance)}</td>
                    {canEdit ? (
                      <td className="px-5 py-3 text-right">
                        {dirty ? (
                          <SaveButton
                            type="button"
                            pending={pendingId === project.id}
                            onClick={() => save(project.id)}
                            className="h-10 px-4"
                          />
                        ) : (
                          <span className="text-xs text-[#8a857c]">{savedId === project.id ? "Saved" : ""}</span>
                        )}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </article>

      <div id="finance-overview" className="grid scroll-mt-24 gap-4 xl:grid-cols-2">
        <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Financial overview</h2>
            <label className="text-sm text-[#6f6b64]">
              <span className="sr-only">Project</span>
              <select value={focus} onChange={(event) => setFocus(event.target.value)} className="h-10 rounded-full border border-[#e6e1d8] bg-white px-3">
                <option value="all">All projects</option>
                {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
              </select>
            </label>
          </div>
          <div className="mt-4">
            <OverviewBars budget={chartBudget} received={chartReceived} spent={chartSpent} remaining={chartRemaining} />
          </div>
        </article>

        <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Project-wise summary</h2>
            <a href="#project-ledger" className="text-sm text-[#6f6b64] underline-offset-4 hover:underline">View all</a>
          </div>
          {rows.length === 0 ? <p className="mt-6 text-sm text-[#8a857c]">No projects to summarise.</p> : (
            <ul className="mt-4 space-y-4">
              {rows.map(({ project, budget, received: projectReceived, balance: rowBalance }) => {
                const base = budget && budget > 0 ? budget : Math.max(projectReceived, 1);
                const width = Math.max(0, Math.min(100, Math.round((projectReceived / base) * 100)));
                return (
                  <li key={project.id} className="flex items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#f3efe8] text-xs font-semibold text-[#6d5b3f]">
                      {project.name.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <Link href={`/projects/${project.id}?tab=finance`} className="truncate font-medium">{project.name}</Link>
                        <span className={`shrink-0 font-medium ${rowBalance < 0 ? "text-[#8a4032]" : ""}`}>{money(rowBalance)}</span>
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#f3efe8]">
                        <div className="h-full rounded-full bg-[#3d4f3a]" style={{ width: `${width}%` }} />
                      </div>
                    </div>
                    <span className="w-10 shrink-0 text-right text-xs text-[#6f6b64]">{budget ? `${width}%` : "—"}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </article>
      </div>

      <div id="transactions" className="grid scroll-mt-24 gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
        <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold">Recent transactions</h2>
              <FoldArrow open={historyOpen} label={historyOpen ? "Hide projects" : "Show projects"} onClick={() => setHistoryOpen((open) => !open)} />
            </div>
            {canEdit ? <Link href="/finance/expense" className="text-sm text-[#6f6b64] underline-offset-4 hover:underline">Add expense</Link> : null}
          </div>
          {historyOpen ? (
            <div className="mt-2">
              <ProjectStacks groups={historyGroups} empty="No projects yet." plain />
            </div>
          ) : (
            <p className="mt-4 text-sm text-[#8a857c]">Open the arrow to see each project, then open a project for its expenses and receipts.</p>
          )}
        </article>

        <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold">Pending payments</h2>
              <SectionArrow href="/finance/payments" label="All payment requests" />
            </div>
          </div>
          <div className="mt-4 space-y-3">
            <Link href="/finance/payments" className="flex items-center justify-between rounded-2xl bg-[#fbf4d8] px-4 py-3 text-[#7a6230]">
              <span>
                <span className="block text-sm font-medium">Payment requests</span>
                <span className="block text-xs text-[#9a7840]">Awaiting approval</span>
              </span>
              <span className="grid h-8 min-w-8 place-items-center rounded-full bg-white px-2 text-sm font-semibold text-[#1c1c1a]">{pendingRequests.length}</span>
            </Link>
            <Link href="/finance/payments" className="flex items-center justify-between rounded-2xl bg-[#f8ebe3] px-4 py-3 text-[#7a4e3a]">
              <span>
                <span className="block text-sm font-medium">Approved, not closed</span>
                <span className="block text-xs text-[#7a4e3a]">Still open on the books</span>
              </span>
              <span className="grid h-8 min-w-8 place-items-center rounded-full bg-white px-2 text-sm font-semibold text-[#1c1c1a]">{approvedRequests.length}</span>
            </Link>
          </div>
          {requests.length > 0 ? (
            <ul className="mt-4 space-y-2">
              {requests.slice(0, 4).map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-3">
                  <Link href={row.href} className="flex min-w-0 flex-1 items-center justify-between gap-3 text-sm">
                    <span className="truncate">{row.label}</span>
                    <span className="shrink-0 font-medium">{row.amount}</span>
                  </Link>
                  {canDelete ? <AdminDelete id={row.id} kind="payment" name={row.label} /> : null}
                </li>
              ))}
            </ul>
          ) : null}
        </article>
      </div>
    </div>
  );
}

export function BooksEditor({ projectId, budget, spent, received }: { projectId: string; budget: number | null; spent: number; received: number }) {
  const openingBudget = budget === null ? "" : plain(budget);
  const [draftBudget, setDraftBudget] = useState(openingBudget);
  const [draftSpent, setDraftSpent] = useState(plain(spent));
  const [draftReceived, setDraftReceived] = useState(plain(received));
  const [savedBudget, setSavedBudget] = useState(openingBudget);
  const [savedSpent, setSavedSpent] = useState(plain(spent));
  const [savedReceived, setSavedReceived] = useState(plain(received));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const balance = readAmount(draftReceived, received) - readAmount(draftSpent, spent);
  const dirty = draftBudget !== savedBudget || draftSpent !== savedSpent || draftReceived !== savedReceived;

  return (
    <div className="rounded-[18px] border border-[#e6e1d8] bg-white px-4 py-4 sm:col-span-2 lg:col-span-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block text-xs text-[#8a857c]">
          Budget
          <AmountField className="mt-2" label="Budget" value={draftBudget} onChange={(value) => { setSaved(false); setDraftBudget(value); }} />
        </label>
        <label className="block text-xs text-[#8a857c]">
          Spent
          <AmountField className="mt-2" label="Spend" value={draftSpent} onChange={(value) => { setSaved(false); setDraftSpent(value); }} />
        </label>
        <label className="block text-xs text-[#8a857c]">
          Selling price
          <AmountField className="mt-2" label="Selling price" value={draftReceived} onChange={(value) => { setSaved(false); setDraftReceived(value); }} />
        </label>
        <div>
          <p className="text-xs text-[#8a857c]">Profit</p>
          <p className={`mt-2 text-lg font-semibold ${balance < 0 ? "text-[#8a4032]" : "text-[#2f7d57]"}`}>{money(balance)}</p>
          <p className="text-xs text-[#8a857c]">Selling price minus spend</p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <SaveButton
          type="button"
          pending={pending}
          disabled={!dirty}
          className="h-10"
          onClick={async () => {
            setPending(true);
            setError(null);
            const formData = new FormData();
            formData.set("projectId", projectId);
            formData.set("budget", draftBudget);
            formData.set("spent", draftSpent);
            formData.set("received", draftReceived);
            const result = await saveProjectBooks(formData);
            setPending(false);
            if (result?.error) {
              setError(result.error);
              return;
            }
            setSavedBudget(draftBudget);
            setSavedSpent(draftSpent);
            setSavedReceived(draftReceived);
            setSaved(true);
          }}
        />
        {saved && !dirty ? <span className="text-xs text-[#2f7d57]">Saved</span> : null}
        {error ? <span className="text-sm text-[#8a4032]">{error}</span> : null}
      </div>
    </div>
  );
}

function SectionArrow({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="grid h-8 w-8 place-items-center rounded-full border border-[#e6e1d8] bg-[#fbfaf7] text-[#1c1c1a] transition hover:-translate-y-0.5 hover:border-[#c4a574]"
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M6 3.5 10.5 8 6 12.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </Link>
  );
}

function AmountField({ label, value, onChange, className = "" }: { label: string; value: string; onChange: (value: string) => void; className?: string }) {
  return (
    <span className={`relative block ${className}`}>
      <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[10px] tracking-[0.04em] text-[#8a857c]">AED</span>
      <input
        aria-label={label}
        inputMode="decimal"
        min="0"
        step="0.01"
        type="number"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full min-w-[8.5rem] rounded-xl border border-[#e6e1d8] bg-[#fbfaf7] pr-3 pl-10 text-right text-sm text-[#1c1c1a]"
      />
    </span>
  );
}

function Meter({ label, value, width, bar }: { label: string; value: number; width: number; bar: string }) {
  return (
    <div>
      <div className="mb-1 flex items-start justify-between gap-3 text-xs text-white/70">
        <span className="shrink-0">{label}</span>
        <span className="min-w-0 text-right">{money(value)}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
        <div className={`h-full rounded-full ${bar}`} style={{ width: `${Math.max(0, Math.min(100, width))}%` }} />
      </div>
    </div>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 border-[#e6e1d8] px-4 py-5 odd:border-r even:border-r-0 [&:nth-child(-n+2)]:border-b">
      <p className="text-xs tracking-[0.04em] text-[#8a857c]">{label}</p>
      <p className="mt-2 break-words text-lg font-semibold leading-tight tracking-[-0.03em] text-[#1c1c1a] sm:text-xl">{value}</p>
    </div>
  );
}
