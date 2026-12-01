import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export type PaymentRequest = {
  id: string;
  code: string;
  amount: number;
  reason: string;
  project_id: string | null;
  requester_id: string;
  recipient_id: string;
  due_on: string | null;
  title: string | null;
  expense_category: string | null;
  request_on: string | null;
  attachment_path: string | null;
  status: string;
  decision_note: string | null;
  decided_by: string | null;
  decided_at: string | null;
  paid_amount: number | null;
  paid_on: string | null;
  payment_method: string | null;
  payment_reference: string | null;
  proof_path: string | null;
  payer_id: string | null;
  confirmed_by: string | null;
  confirmed_at: string | null;
  created_at: string;
  project_name?: string | null;
  requester_name?: string | null;
  recipient_name?: string | null;
};

const statuses = ["pending", "approved", "rejected", "processing", "paid", "cancelled"] as const;

export function paymentStatusLabel(status: string) {
  return status.replaceAll("_", " ");
}

export async function loadPayments(filters: {
  box?: string;
  q?: string;
  from?: string;
  to?: string;
  project?: string;
  person?: string;
  status?: string;
}) {
  const session = await loadStudioSession();
  const empty = {
    session,
    error: null as string | null,
    requests: [] as PaymentRequest[],
    projects: [] as { id: string; name: string }[],
    people: [] as { id: string; full_name: string }[],
    selfApproval: false,
    userId: "",
  };
  if (!session.configured) return { ...empty, error: "Supabase is not connected." };
  if (!session.signedIn) return { ...empty, error: "Sign in to open payment requests." };
  if (session.role === "client_rep") return { ...empty, error: "Payment requests are internal. This account cannot open them." };

  const supabase = await createClient();
  if (!supabase) return { ...empty, error: "Supabase is not connected." };
  const userId = session.userId ?? "";

  const baseColumns = "id, code, amount, reason, project_id, requester_id, recipient_id, due_on, status, decision_note, paid_amount, paid_on, payment_method, payment_reference, proof_path, payer_id, confirmed_by, confirmed_at, decided_by, decided_at, created_at";
  const detailColumns = `${baseColumns}, title, expense_category, request_on, attachment_path`;

  function scoped(columns: string) {
    let query = supabase!
      .from("payment_requests")
      .select(columns)
      .order("created_at", { ascending: false });
    if (filters.box === "sent") query = query.eq("requester_id", userId);
    if (filters.box === "received") query = query.eq("recipient_id", userId);
    if (filters.box === "pending") query = query.eq("status", "pending").eq("recipient_id", userId);
    if (filters.box === "paid") query = query.eq("status", "paid");
    if (filters.status && statuses.includes(filters.status as (typeof statuses)[number])) query = query.eq("status", filters.status);
    if (filters.project) query = query.eq("project_id", filters.project);
    if (filters.from) query = query.gte("created_at", `${filters.from}T00:00:00`);
    if (filters.to) query = query.lte("created_at", `${filters.to}T23:59:59`);
    return query;
  }

  // The request list and the lookups go out together (one round trip instead of two).
  const [firstRequests, projects, contacts, settings] = await Promise.all([
    scoped(detailColumns),
    supabase.from("projects").select("id, name").order("name"),
    supabase.rpc("payment_contacts"),
    supabase.from("company_settings").select("allow_self_approval").eq("id", 1).maybeSingle(),
  ]);
  let requests = firstRequests;
  if (requests.error && /title|expense_category|request_on|attachment_path/.test(requests.error.message)) {
    requests = await scoped(baseColumns);
  }

  if (requests.error) return { ...empty, error: requests.error.message };
  let rows = (requests.data ?? []) as unknown as PaymentRequest[];
  const projectNames = new Map((projects.data ?? []).map((project) => [project.id, project.name]));
  const people = ((contacts.data ?? []) as { id: string; full_name: string }[]) ?? [];
  const peopleNames = new Map(people.map((person) => [person.id, person.full_name]));
  if (contacts.error && session.role === "admin") {
    const fallback = await supabase.from("profiles").select("id, full_name").eq("active", true).order("full_name");
    for (const person of fallback.data ?? []) peopleNames.set(person.id, person.full_name);
  }

  rows = rows.map((row) => ({
    ...row,
    amount: Number(row.amount),
    paid_amount: row.paid_amount === null ? null : Number(row.paid_amount),
    title: row.title ?? null,
    expense_category: row.expense_category ?? null,
    request_on: row.request_on ?? null,
    attachment_path: row.attachment_path ?? null,
    project_name: row.project_id ? projectNames.get(row.project_id) ?? null : null,
    requester_name: peopleNames.get(row.requester_id) ?? null,
    recipient_name: peopleNames.get(row.recipient_id) ?? null,
  }));

  const needle = filters.q?.trim().toLowerCase() ?? "";
  if (needle) {
    rows = rows.filter((row) =>
      [row.code, row.reason, row.title, row.project_name, row.requester_name, row.recipient_name, row.payment_reference]
        .some((value) => value?.toLowerCase().includes(needle)),
    );
  }
  if (filters.person) {
    rows = rows.filter((row) => row.requester_id === filters.person || row.recipient_id === filters.person);
  }

  return {
    session,
    error: projects.error?.message ?? null,
    requests: rows,
    projects: projects.data ?? [],
    people: people.length > 0 ? people : [...peopleNames.entries()].map(([id, full_name]) => ({ id, full_name })),
    selfApproval: Boolean(settings.data?.allow_self_approval),
    userId,
  };
}

export async function loadPayment(id: string) {
  const list = await loadPayments({});
  const request = list.requests.find((row) => row.id === id) ?? null;
  if (!list.session.signedIn || list.error && !request) {
    return { ...list, request, history: [], proofUrl: null as string | null, attachmentUrl: null as string | null, userId: "" };
  }
  const supabase = await createClient();
  if (!supabase || !request) return { ...list, request, history: [], proofUrl: null as string | null, attachmentUrl: null as string | null, userId: "" };

  const historyQuery = supabase
    .from("payment_request_history")
    .select("id, action, from_status, to_status, note, created_at, actor_name")
    .eq("request_id", id)
    .order("created_at");
  const proofQuery = request.proof_path
    ? supabase.storage.from("payment-proofs").createSignedUrl(request.proof_path, 600)
    : Promise.resolve({ data: null });
  const attachmentQuery = request.attachment_path
    ? supabase.storage.from("payment-proofs").createSignedUrl(request.attachment_path, 600)
    : Promise.resolve({ data: null });
  const [history, proof, attachment] = await Promise.all([
    historyQuery,
    proofQuery,
    attachmentQuery,
    supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null).eq("link", `/finance/payments/${id}`),
  ]);
  const proofUrl = proof.data?.signedUrl ?? null;
  const attachmentUrl = attachment.data?.signedUrl ?? null;

  return {
    ...list,
    request,
    history: history.data ?? [],
    proofUrl,
    attachmentUrl,
    userId: list.userId,
    historyError: history.error?.message ?? null,
  };
}
