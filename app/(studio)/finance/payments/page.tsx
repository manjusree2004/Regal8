import { FileButton } from "@/components/file-button";
import Link from "@/components/intent-link";
import { AdminDelete } from "@/components/admin-delete";
import { loadPayments, paymentStatusLabel } from "@/lib/payments";
import { money, shortDate } from "@/lib/format";
import { StatusChip, StatusPill } from "@/components/status-mark";
import { DataTable } from "@/components/studio-table";

export const dynamic = "force-dynamic";

const boxes = [
  { id: "all", label: "All visible" },
  { id: "received", label: "Received" },
  { id: "sent", label: "Sent" },
  { id: "pending", label: "Needs my decision" },
  { id: "paid", label: "Paid" },
];

export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ box?: string; q?: string; from?: string; to?: string; project?: string; person?: string; status?: string }>;
}) {
  const filters = await searchParams;
  const data = await loadPayments(filters);
  const box = filters.box || "all";
  const pending = data.requests.filter((row) => row.status === "pending").length;
  const paid = data.requests.filter((row) => row.status === "paid");
  const paidTotal = paid.reduce((sum, row) => sum + (row.paid_amount ?? row.amount), 0);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs tracking-[0.16em] text-[#8a857c]">FINANCE</p>
          <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Payment requests</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6f6b64]">
            Ask a colleague to pay, then attach the bank screenshot after the transfer is made outside REGAL 8. This page records the request and the proof. It does not send money or check the bank.
          </p>
        </div>
        {data.session.signedIn && data.session.role !== "client_rep" ? (
          <Link href="/finance/payments/new" className="inline-flex h-11 items-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white">Request payment</Link>
        ) : null}
      </div>
      {data.error ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">{data.error}</p> : null}
      {data.session.signedIn && !data.error ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <Card label="In this view" value={String(data.requests.length)} />
          <Card label="Still pending" value={String(pending)} />
          <Card label="Paid in this view" value={paid.length === 0 ? "No paid records" : money(paidTotal)} />
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {boxes.map((item) => {
          const active = box === item.id;
          const href = item.id === "all" ? "/finance/payments" : `/finance/payments?box=${item.id}`;
          if (item.id === "pending" || item.id === "paid") {
            return <StatusChip key={item.id} href={href} status={item.id} label={item.label} active={active} />;
          }
          return (
            <Link
              key={item.id}
              href={href}
              className={`rounded-full px-4 py-2 text-sm ${active ? "bg-[#1c1c1a] text-white" : "border border-[#e6e1d8] bg-white text-[#6f6b64]"}`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
      <form action="/finance/payments" className="grid gap-3 rounded-[22px] border border-[#e6e1d8] bg-white p-4 md:grid-cols-3">
        <input type="hidden" name="box" value={box === "all" ? "" : box} />
        <label className="text-sm text-[#6f6b64]">Search
          <input name="q" defaultValue={filters.q ?? ""} className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]" />
        </label>
        <label className="text-sm text-[#6f6b64]">From
          <input type="date" name="from" defaultValue={filters.from ?? ""} className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3" />
        </label>
        <label className="text-sm text-[#6f6b64]">To
          <input type="date" name="to" defaultValue={filters.to ?? ""} className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3" />
        </label>
        <label className="text-sm text-[#6f6b64]">Project
          <select name="project" defaultValue={filters.project ?? ""} className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3">
            <option value="">All projects</option>
            {data.projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
          </select>
        </label>
        <label className="text-sm text-[#6f6b64]">Person
          <select name="person" defaultValue={filters.person ?? ""} className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3">
            <option value="">Anyone</option>
            {data.people.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
          </select>
        </label>
        <label className="text-sm text-[#6f6b64]">Status
          <select name="status" defaultValue={filters.status ?? ""} className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3">
            <option value="">Any status</option>
            {["pending", "approved", "rejected", "processing", "paid", "cancelled"].map((status) => (
              <option key={status} value={status}>{paymentStatusLabel(status)}</option>
            ))}
          </select>
        </label>
        <button className="h-11 rounded-full bg-[#1c1c1a] px-5 text-sm text-white md:col-span-3">Filter</button>
      </form>
      {data.session.signedIn && !data.error ? (
        <DataTable
          columns={["Request", "Amount", "To", "Project", "Due", "Status", "Proof", ...(data.session.role === "admin" ? ["Delete"] : [])]}
          empty="No payment requests match."
          rows={data.requests.map((request) => ({
            key: request.id,
            href: `/finance/payments/${request.id}`,
            cells: [
              request.title || request.code,
              money(request.amount),
              request.recipient_name || "A colleague",
              request.project_name || "—",
              request.due_on ? shortDate(request.due_on) : "—",
              <StatusPill key="status" status={request.status} />,
              request.proof_path ? <Link href={`/finance/payments/${request.id}`}>Open</Link> : "—",
              ...(data.session.role === "admin" ? [<AdminDelete key="delete" id={request.id} kind="payment" name={request.title || request.code} />] : []),
            ],
          }))}
        />
      ) : null}
      <p className="text-sm text-[#6f6b64]">
        <Link href="/finance" className="underline-offset-4 hover:underline">Back to finance</Link>
        {" · "}
        <FileButton href="/finance/payments/export" className="underline-offset-4 hover:underline">Export this list as CSV</FileButton>
      </p>
    </section>
  );
}

function Card({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[22px] border border-[#e6e1d8] bg-white px-5 py-4">
      <p className="text-sm text-[#8a857c]">{label}</p>
      <p className="mt-1 text-xl font-semibold">{value}</p>
    </div>
  );
}
