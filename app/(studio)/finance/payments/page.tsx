import Link from "@/components/intent-link";
import { loadPayments, paymentStatusLabel } from "@/lib/payments";
import { money, displayDate } from "@/lib/format";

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
        {boxes.map((item) => (
          <Link
            key={item.id}
            href={item.id === "all" ? "/finance/payments" : `/finance/payments?box=${item.id}`}
            className={`rounded-full px-4 py-2 text-sm ${box === item.id ? "bg-[#1c1c1a] text-white" : "border border-[#e6e1d8] bg-white text-[#6f6b64]"}`}
          >
            {item.label}
          </Link>
        ))}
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
      {data.session.signedIn && !data.error && data.requests.length === 0 ? (
        <p className="rounded-[22px] border border-[#e6e1d8] bg-white px-5 py-12 text-sm text-[#8a857c]">No payment requests match. Nothing here is a sample.</p>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {data.requests.map((request) => (
            <li key={request.id}>
              <Link href={`/finance/payments/${request.id}`} className="block rounded-[22px] border border-[#e6e1d8] bg-white p-5 hover:border-[#d9d3c8]">
                <span className="flex items-start justify-between gap-3">
                  <span>
                    <span className="block text-xs tracking-[0.14em] text-[#8a857c]">{request.code}</span>
                    <span className="mt-1 block text-lg font-semibold">{money(request.amount)}</span>
                  </span>
                  <span className="rounded-full bg-[#f3f0ea] px-3 py-1 text-xs capitalize text-[#6f6b64]">{paymentStatusLabel(request.status)}</span>
                </span>
                <span className="mt-3 block text-sm leading-6 text-[#6f6b64]">{request.reason}</span>
                <span className="mt-2 block text-sm text-[#8a857c]">
                  To {request.recipient_name || "a colleague"}
                  {request.project_name ? ` · ${request.project_name}` : ""}
                  {request.due_on ? ` · due ${displayDate(request.due_on)}` : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-[#6f6b64]">
        <Link href="/finance" className="underline-offset-4 hover:underline">Back to finance</Link>
        {" · "}
        <Link href="/finance/payments/export" className="underline-offset-4 hover:underline">Export this list as CSV</Link>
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
