import Link from "@/components/intent-link";
import { notFound } from "next/navigation";
import { AdminDelete } from "@/components/admin-delete";
import { SnagCommentForm, SnagStatusForm, SnagUploadForm } from "@/components/snag-forms";
import { StatusPill } from "@/components/status-mark";
import { snagStatusLabel } from "@/lib/snags";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";
import { displayDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function SnagDetailPage({ params }: { params: Promise<{ id: string; snagId: string }> }) {
  const { id, snagId } = await params;
  const session = await loadStudioSession();
  if (!session.signedIn) return <p className="text-sm text-[#6f6b64]">Sign in to open this snag.</p>;
  const supabase = await createClient();
  if (!supabase) return <p className="text-sm text-[#6f6b64]">Supabase is not connected.</p>;

  const snag = await supabase
    .from("snags")
    .select("id, project_id, task_id, code, title, description, location, category, priority, status, reported_on, assignee_id, target_date, remarks")
    .eq("id", snagId)
    .eq("project_id", id)
    .maybeSingle();
  if (snag.error?.message.includes("schema cache")) {
    return <p className="text-sm leading-6 text-[#6f6b64]">Snag tracking is not set up yet. Ask the studio admin to finish the setup.</p>;
  }
  if (snag.error) return <p className="text-sm text-[#8a4032]">{snag.error.message}</p>;
  if (!snag.data) notFound();

  const user = await supabase.auth.getUser();
  const userId = user.data.user?.id ?? "";
  const [files, comments, events, profiles, membership] = await Promise.all([
    supabase.from("snag_files").select("id, file_path, file_name, kind, created_at").eq("snag_id", snagId).order("created_at"),
    supabase.from("snag_comments").select("id, body, created_by, created_at").eq("snag_id", snagId).order("created_at"),
    supabase.from("snag_events").select("id, action, from_status, to_status, note, actor_id, created_at").eq("snag_id", snagId).order("created_at"),
    supabase.from("profiles").select("id, full_name"),
    supabase.from("project_members").select("can_edit, can_approve").eq("project_id", id).eq("user_id", userId).maybeSingle(),
  ]);
  const names = new Map((profiles.data ?? []).map((person) => [person.id, person.full_name]));
  const signed = await Promise.all((files.data ?? []).map(async (file) => {
    const url = await supabase.storage.from("snag-files").createSignedUrl(file.file_path, 600);
    return { ...file, url: url.data?.signedUrl ?? null };
  }));
  const isAssignee = snag.data.assignee_id === userId;
  const canReview = session.role === "admin" || Boolean(membership.data?.can_edit || membership.data?.can_approve);
  const canWrite = session.role !== "client_rep" && (canReview || isAssignee);

  return (
    <section className="space-y-4">
      <Link href={`/projects/${id}?tab=snags`} className="text-sm text-[#6f6b64] underline-offset-4 hover:underline">Project snags</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs tracking-[0.16em] text-[#8a857c]">{snag.data.code}</p>
          <h1 className="text-[32px] font-semibold tracking-[-0.03em]">{snag.data.title}</h1>
        </div>
        <StatusPill status={snag.data.status} />
      </div>
      <p className="max-w-2xl text-sm leading-6 text-[#6f6b64]">{snag.data.description || "No description has been saved."}</p>
      <dl className="grid gap-3 rounded-[22px] border border-[#e6e1d8] bg-white p-5 text-sm sm:grid-cols-2">
        <Item label="Location" value={snag.data.location || "Not set"} />
        <Item label="Category" value={snag.data.category || "Not set"} />
        <Item label="Priority" value={snag.data.priority} />
        <Item label="Reported" value={displayDate(snag.data.reported_on)} />
        <Item label="Assigned" value={snag.data.assignee_id ? names.get(snag.data.assignee_id) || "Saved member" : "Unassigned"} />
        <Item label="Target" value={snag.data.target_date ? displayDate(snag.data.target_date) : "Not set"} />
        <Item label="Linked task" value={snag.data.task_id ? "Open in Tasks" : "No linked task"} />
      </dl>
      {snag.data.task_id ? <Link href={`/tasks/${snag.data.task_id}`} className="text-sm underline-offset-4 hover:underline">Open linked task</Link> : null}
      {session.role === "admin" ? <AdminDelete id={snagId} kind="snag" name={snag.data.title} redirectTo={`/projects/${id}?tab=snags`} /> : null}
      {snag.data.remarks ? <p className="text-sm text-[#6f6b64]">Remarks: {snag.data.remarks}</p> : null}

      <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
        <h2 className="text-lg font-semibold">Files</h2>
        {signed.length === 0 ? <p className="mt-2 text-sm text-[#8a857c]">No files have been saved.</p> : (
          <ul className="mt-3 space-y-2 text-sm">
            {signed.map((file) => (
              <li key={file.id}>
                {file.url ? <a href={file.url} target="_blank" rel="noreferrer" className="underline-offset-4 hover:underline">{file.file_name}</a> : file.file_name}
                <span className="text-[#6f6b64]"> · {file.kind}</span>
              </li>
            ))}
          </ul>
        )}
        {canWrite ? <div className="mt-4"><SnagUploadForm id={snagId} projectId={id} kind="rectification" /></div> : null}
      </article>

      {canWrite ? (
        <SnagStatusForm id={snagId} projectId={id} status={snag.data.status} canReview={canReview && !isAssignee || session.role === "admin"} isAssignee={isAssignee} />
      ) : null}

      <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
        <h2 className="text-lg font-semibold">Comments</h2>
        {(comments.data ?? []).length === 0 ? <p className="mt-2 text-sm text-[#8a857c]">No comments yet.</p> : (
          <ul className="mt-3 divide-y divide-[#f0ece6]">
            {(comments.data ?? []).map((comment) => (
              <li key={comment.id} className="py-3 text-sm">
                <span className="font-medium">{names.get(comment.created_by) || "Member"}</span>
                <span className="text-[#6f6b64]"> · {comment.body}</span>
              </li>
            ))}
          </ul>
        )}
        {canWrite ? <div className="mt-4"><SnagCommentForm id={snagId} projectId={id} /></div> : null}
      </article>

      <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
        <h2 className="text-lg font-semibold">Activity</h2>
        {(events.data ?? []).length === 0 ? <p className="mt-2 text-sm text-[#8a857c]">No activity yet.</p> : (
          <ul className="mt-3 divide-y divide-[#f0ece6]">
            {(events.data ?? []).map((event) => (
              <li key={event.id} className="py-3 text-sm capitalize text-[#6f6b64]">
                <span className="font-medium text-[#1c1c1a]">{snagStatusLabel(event.action)}</span>
                {event.actor_id ? ` · ${names.get(event.actor_id) || "Member"}` : ""}
                {event.from_status ? ` · ${snagStatusLabel(event.from_status)} to ${snagStatusLabel(event.to_status ?? "")}` : ""}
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
      <dd className="mt-1 font-medium capitalize text-[#1c1c1a]">{value}</dd>
    </div>
  );
}
