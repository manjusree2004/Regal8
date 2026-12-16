import { NextResponse } from "next/server";
import { datedName, nameHeader } from "@/lib/file-name";
import { todayIso, toCsv } from "@/lib/format";
import { loadPayments } from "@/lib/payments";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const data = await loadPayments({
    box: url.searchParams.get("box") ?? undefined,
    q: url.searchParams.get("q") ?? undefined,
    from: url.searchParams.get("from") ?? undefined,
    to: url.searchParams.get("to") ?? undefined,
    project: url.searchParams.get("project") ?? undefined,
    person: url.searchParams.get("person") ?? undefined,
    status: url.searchParams.get("status") ?? undefined,
  });
  if (!data.session.signedIn) return NextResponse.json({ error: "Sign in is required." }, { status: 401 });
  if (data.error) return NextResponse.json({ error: data.error }, { status: 400 });
  const header = ["Request", "Status", "Amount", "Reason", "Project", "Requester", "Recipient", "Due", "Paid amount", "Paid on", "Method", "Reference"];
  const body = data.requests.map((row) => [
    row.code,
    row.status,
    row.amount,
    row.reason,
    row.project_name ?? "",
    row.requester_name ?? "",
    row.recipient_name ?? "",
    row.due_on ?? "",
    row.paid_amount ?? "",
    row.paid_on ?? "",
    row.payment_method ?? "",
    row.payment_reference ?? "",
  ]);
  return new NextResponse(toCsv([header, ...body]), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": nameHeader(datedName(todayIso(), "Payment requests", ".csv")),
    },
  });
}
