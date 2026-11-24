"use client";

import { useState } from "react";
import Link from "next/link";
import { OverviewBars } from "@/components/overview-bars";
import { money, shortDate } from "@/lib/format";

export type FinanceProject = {
  id: string;
  name: string;
  budget: number | null;
  received: number;
  spent: number;
  labour: number;
  materials: number;
  equipment: number;
  other: number;
};

export type FinanceTransaction = {
  id: string;
  kind: "Expense" | "Receipt";
  title: string;
  detail: string;
  date: string;
  amount: number;
};

export type FinanceRequest = {
  id: string;
  label: string;
  amount: string;
  status: string;
  href: string;
};

export function FinanceBoard({
  projects,
  transactions,
  requests,
}: {
  projects: FinanceProject[];
  transactions: FinanceTransaction[];
  requests: FinanceRequest[];
}) {
  const [focus, setFocus] = useState("all");
  const spent = projects.reduce((sum, project) => sum + project.spent, 0);
  const received = projects.reduce((sum, project) => sum + project.received, 0);
  const budgeted = projects.reduce((sum, project) => sum + (project.budget ?? 0), 0);
  const hasBudget = projects.some((project) => project.budget !== null);
  const pending = hasBudget ? Math.max(budgeted - received, 0) : null;
  const chosen = focus === "all" ? null : projects.find((project) => project.id === focus) ?? null;
  const chartBudget = chosen ? chosen.budget ?? 0 : budgeted;
  const chartReceived = chosen ? chosen.received : received;
  const chartSpent = chosen ? chosen.spent : spent;
  const chartRemaining = Math.max(chartBudget - chartSpent, 0);
  const pendingRequests = requests.filter((row) => row.status === "pending");
  const approvedRequests = requests.filter((row) => row.status === "approved");

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Summary label="Spent" value={money(spent)} tint="bg-[#1c1c1a] text-white" />
        <Summary label="Received" value={money(received)} tint="bg-[#e7f6ee]" />
        <Summary label="Still to collect" value={pending === null ? "No budget set" : money(pending)} tint="bg-[#fde8e4]" />
        <Summary label="Balance" value={money(received - spent)} tint="bg-white" />
      </div>

      <article id="project-ledger" className="scroll-mt-24 overflow-hidden rounded-[22px] border border-[#e6e1d8] bg-white">
        <div className="border-b border-[#f0ece6] px-5 py-4">
          <h2 className="text-lg font-semibold">Projects</h2>
          <p className="mt-1 text-sm text-[#6f6b64]">Budget, cost, and money received for each project.</p>
        </div>
        {projects.length === 0 ? (
          <p className="px-5 py-8 text-sm text-[#8a857c]">No projects are visible on this account.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#f0ece6] text-xs tracking-[0.06em] text-[#8a857c]">
                  <th className="px-5 py-3 font-medium">Project</th>
                  <th className="px-3 py-3 text-right font-medium">Budget</th>
                  <th className="px-3 py-3 text-right font-medium">Labour</th>
                  <th className="px-3 py-3 text-right font-medium">Materials</th>
                  <th className="px-3 py-3 text-right font-medium">Other</th>
                  <th className="px-3 py-3 text-right font-medium">Spent</th>
                  <th className="px-3 py-3 text-right font-medium">Received</th>
                  <th className="px-5 py-3 text-right font-medium">Balance</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((project) => (
                  <tr key={project.id} className="border-b border-[#f0ece6] last:border-b-0">
                    <td className="px-5 py-3">
                      <Link href={`/projects/${project.id}?tab=finance`} className="font-medium underline-offset-4 hover:underline">{project.name}</Link>
                    </td>
                    <td className="px-3 py-3 text-right text-[#6f6b64]">{project.budget === null ? "—" : money(project.budget)}</td>
                    <td className="px-3 py-3 text-right">{money(project.labour)}</td>
                    <td className="px-3 py-3 text-right">{money(project.materials)}</td>
                    <td className="px-3 py-3 text-right">{money(project.other + project.equipment)}</td>
                    <td className="px-3 py-3 text-right font-medium">{money(project.spent)}</td>
                    <td className="px-3 py-3 text-right">{money(project.received)}</td>
                    <td className="px-5 py-3 text-right font-medium">{money(project.received - project.spent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
          {projects.length === 0 ? <p className="mt-6 text-sm text-[#8a857c]">No projects to summarise.</p> : (
            <ul className="mt-4 space-y-4">
              {projects.map((project) => {
                const base = project.budget && project.budget > 0 ? project.budget : Math.max(project.spent, project.received, 1);
                const width = Math.max(0, Math.min(100, Math.round((project.received / base) * 100)));
                return (
                  <li key={project.id} className="flex items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#f3efe8] text-xs font-semibold text-[#6d5b3f]">
                      {project.name.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <Link href={`/projects/${project.id}?tab=finance`} className="truncate font-medium">{project.name}</Link>
                        <span className="shrink-0 font-medium">{money(project.received)}</span>
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#f3efe8]">
                        <div className="h-full rounded-full bg-[#3d4f3a]" style={{ width: `${width}%` }} />
                      </div>
                    </div>
                    <span className="w-10 shrink-0 text-right text-xs text-[#6f6b64]">{project.budget ? `${width}%` : "—"}</span>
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
            <h2 className="text-lg font-semibold">Recent transactions</h2>
            <Link href="/finance/expense" className="text-sm text-[#6f6b64] underline-offset-4 hover:underline">Add expense</Link>
          </div>
          {transactions.length === 0 ? <p className="mt-6 text-sm text-[#8a857c]">No expenses or client receipts saved yet.</p> : (
            <ul className="mt-4 divide-y divide-[#f0ece6]">
              {transactions.map((row) => (
                <li key={`${row.kind}-${row.id}`} className="flex items-center gap-3 py-3">
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-semibold ${row.kind === "Receipt" ? "bg-[#e7f6ee] text-[#2f7d57]" : "bg-[#f7f4ee] text-[#8a4032]"}`}>
                    {row.kind === "Receipt" ? "+" : "−"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{row.title}</p>
                    <p className="truncate text-xs text-[#8a857c]">{shortDate(row.date)} · {row.detail}</p>
                  </div>
                  <span className={`shrink-0 text-sm font-semibold ${row.kind === "Receipt" ? "text-[#2f7d57]" : "text-[#8a4032]"}`}>
                    {row.kind === "Receipt" ? "+" : "−"} {money(row.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Pending payments</h2>
            <Link href="/finance/payments" className="text-sm text-[#6f6b64] underline-offset-4 hover:underline">View all</Link>
          </div>
          <div className="mt-4 space-y-3">
            <Link href="/finance/payments" className="flex items-center justify-between rounded-2xl bg-[#f7f4ee] px-4 py-3">
              <span>
                <span className="block text-sm font-medium">Payment requests</span>
                <span className="block text-xs text-[#8a857c]">Awaiting approval</span>
              </span>
              <span className="grid h-8 min-w-8 place-items-center rounded-full bg-white px-2 text-sm font-semibold">{pendingRequests.length}</span>
            </Link>
            <Link href="/finance/payments" className="flex items-center justify-between rounded-2xl bg-[#f7f4ee] px-4 py-3">
              <span>
                <span className="block text-sm font-medium">Approved, not closed</span>
                <span className="block text-xs text-[#8a857c]">Still open on the books</span>
              </span>
              <span className="grid h-8 min-w-8 place-items-center rounded-full bg-white px-2 text-sm font-semibold">{approvedRequests.length}</span>
            </Link>
          </div>
          {requests.length > 0 ? (
            <ul className="mt-4 space-y-2">
              {requests.slice(0, 4).map((row) => (
                <li key={row.id}>
                  <Link href={row.href} className="flex items-center justify-between gap-3 text-sm">
                    <span className="truncate">{row.label}</span>
                    <span className="shrink-0 font-medium">{row.amount}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </article>
      </div>
    </div>
  );
}

function Summary({ label, value, tint }: { label: string; value: string; tint: string }) {
  return (
    <div className={`rounded-[22px] border border-[#e6e1d8] px-4 py-4 ${tint}`}>
      <p className="text-xs tracking-[0.04em] opacity-70">{label}</p>
      <p className="mt-2 text-xl font-semibold tracking-[-0.03em] sm:text-2xl">{value}</p>
    </div>
  );
}
