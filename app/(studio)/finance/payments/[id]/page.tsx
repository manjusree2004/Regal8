import Link from "@/components/intent-link";
import { notFound } from "next/navigation";
import { AdminDelete } from "@/components/admin-delete";
import { ConfirmPaid, PaymentDecision, PaymentProofForm } from "@/components/payment-actions";
import { StatusPill } from "@/components/status-mark";
import { money, displayDate } from "@/lib/format";
import { loadPayment } from "@/lib/payments";

export const dynamic = "force-dynamic";

export default async function PaymentDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ attachment?: string }>;
}) {
  const { id } = await params;
  const attachmentFailed = (await searchParams).attachment === "failed";
  const data = await loadPayment(id);
  if (!data.session.signedIn) return <p className="text-sm text-[#6f6b64]">Sign in to open this request.</p>;
  if (!data.request) {
    if (data.error) return <p className="text-sm text-[#8a4032]">{data.error}</p>;
    notFound();
  }

  const request = data.request;
  const userId = data.userId;
  const isRecipient = userId === request.recipient_id;
  const isRequester = userId === request.requester_id;
  const isAdmin = data.session.role === "admin";
  const canDecide = (isRecipient || isAdmin) && (!isRequester || data.selfApproval);
  const actions = request.status === "pending"
    ? ["approved", "rejected", ...(isRequester || isAdmin ? ["cancelled"] : [])]
    : request.status === "approved"
      ? ["rejected", ...(isRequester || isAdmin ? ["cancelled"] : [])]
      : request.status === "processing" && (isRequester || isAdmin)
        ? ["cancelled"]
        : [];
  const visibleActions = actions.filter((status) => (status === "cancelled" ? isRequester || isAdmin : canDecide));

  return (
    <section className="space-y-4">
      <Link href="/finance/payments" className="text-sm text-[#6f6b64] underline-offset-4 hover:underline">All requests</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs tracking-[0.16em] text-[#8a857c]">{request.code}</p>
          <h1 className="text-[32px] font-semibold tracking-[-0.03em]">{request.title || money(request.amount)}</h1>
          {request.title ? <p className="mt-1 text-sm text-[#6f6b64]">{money(request.amount)}</p> : null}
        </div>
        <div className="flex flex-col items-end gap-2">
          <StatusPill status={request.status} />
          {isAdmin ? <AdminDelete id={request.id} kind="payment" name={request.title || request.code} redirectTo="/finance/payments" /> : null}
        </div>
      </div>
      {attachmentFailed && !request.attachment_path ? (
        <p className="rounded-2xl border border-[#f0c9c4] bg-[#fdf3f1] px-4 py-3 text-sm leading-6 text-[#8a4032]">
          The request was saved, but its document did not upload. Share the document with {request.recipient_name || "the person paying"} directly, or delete this request and make it again.
        </p>
      ) : null}
      <p className="max-w-2xl text-sm leading-6 text-[#6f6b64]">{request.reason}</p>
      <dl className="grid gap-3 rounded-[22px] border border-[#e6e1d8] bg-white p-5 text-sm sm:grid-cols-2">
        <Item label="Requested by" value={request.requester_name || "Saved member"} />
        <Item label="Sent to" value={request.recipient_name || "Saved member"} />
        <Item label="Category" value={request.expense_category || "Not set"} />
        <Item label="Request date" value={displayDate(request.request_on || request.created_at)} />
        <Item label="Project" value={request.project_name || "Not linked to a project"} />
        <Item label="Due" value={request.due_on ? displayDate(request.due_on) : "No due date"} />
        <Item label="Paid amount" value={request.paid_amount !== null ? money(request.paid_amount) : "Not recorded"} />
        <Item label="Paid on" value={request.paid_on ? displayDate(request.paid_on) : "Not recorded"} />
        <Item label="Method" value={request.payment_method || "Not recorded"} />
        <Item label="Reference" value={request.payment_reference || "Not recorded"} />
      </dl>
      <p className="text-sm leading-6 text-[#6f6b64]">
        The screenshot is evidence for the team to review. REGAL 8 does not transfer the money and does not verify the bank transaction.
      </p>
      {data.attachmentUrl ? (
        <a href={data.attachmentUrl} target="_blank" rel="noreferrer" className="text-sm underline-offset-4 hover:underline">Open supporting document</a>
      ) : null}
      {data.proofUrl ? (
        <a href={data.proofUrl} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-[22px] border border-[#e6e1d8] bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={data.proofUrl} alt="Uploaded payment screenshot" className="max-h-80 w-full object-contain" />
        </a>
      ) : (
        <p className="rounded-[22px] border border-[#e6e1d8] bg-white px-5 py-8 text-sm text-[#8a857c]">No payment screenshot has been saved.</p>
      )}
      <div className="grid gap-3 lg:grid-cols-2">
        {visibleActions.length > 0 ? <PaymentDecision id={request.id} actions={visibleActions} /> : null}
        {canDecide && ["approved", "processing"].includes(request.status) ? <PaymentProofForm id={request.id} amount={request.amount} /> : null}
        {canDecide && request.status === "processing" && request.proof_path ? <ConfirmPaid id={request.id} /> : null}
      </div>
      <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
        <h2 className="text-lg font-semibold">Audit history</h2>
        {data.history.length === 0 ? (
          <p className="mt-2 text-sm text-[#8a857c]">No history is visible yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-[#f0ece6]">
            {data.history.map((event) => (
              <li key={event.id} className="py-3 text-sm text-[#6f6b64]">
                <span className="font-medium capitalize text-[#1c1c1a]">{String(event.action).replaceAll("_", " ")}</span>
                {event.actor_name ? ` · ${event.actor_name}` : ""}
                {event.from_status ? ` · ${event.from_status} to ${event.to_status}` : ""}
                {event.note ? ` · ${event.note}` : ""}
              </li>
            ))}
          </ul>
        )}
      </article>
    </section>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[#8a857c]">{label}</dt>
      <dd className="mt-1 font-medium text-[#1c1c1a]">{value}</dd>
    </div>
  );
}
