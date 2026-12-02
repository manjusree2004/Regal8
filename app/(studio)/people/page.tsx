import Link from "@/components/intent-link";
import { DeleteMemberButton, RestoreMemberButton } from "@/components/member-actions";
import { InvitationActions } from "@/components/invitation-actions";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

const roleLabel: Record<string, string> = {
  admin: "Owner / Admin",
  supervisor: "Supervisor",
  employee: "Employee",
  client_rep: "Client representative",
};

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  const session = await loadStudioSession();
  if (!session.signedIn) return <p className="text-sm text-[#6f6b64]">Sign in to see members.</p>;

  const supabase = await createClient();
  const [{ data, error }, invitations] = await Promise.all([
    supabase!.from("profiles").select("id, full_name, email, role, active").order("full_name"),
    session.role === "admin"
      ? supabase!.from("invitations").select("id, email, full_name, role, status, expires_at, manual_link").order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);
  const currentUserId = session.userId ?? "";
  const missingInvites = Boolean(invitations.error && (invitations.error.message.includes("schema cache") || invitations.error.message.includes("invitations")));
  const pendingEmails = new Set(
    (invitations.data ?? []).filter((invitation) => invitation.status === "pending").map((invitation) => invitation.email.toLowerCase()),
  );
  const visible = (data ?? []).filter((person) => !pendingEmails.has((person.email ?? "").toLowerCase()));
  const members = visible.filter((person) => person.active !== false);
  const removed = visible.filter((person) => person.active === false);
  const sqlEditor = sqlEditorUrl();

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[32px] font-semibold tracking-[-0.03em]">People</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-[#6f6b64]">
            Owner / Admin, supervisor, employee, and client representative accounts. A new person cannot choose their own role.
          </p>
        </div>
        {session.role === "admin" ? (
          <Link href="/people/new" className="inline-flex h-11 items-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white">+ Add member</Link>
        ) : null}
      </div>
      {notice === "invited" ? <Note text="Invitation emailed. They open the link, set a new password, confirm it, and then appear here with the role you selected." /> : null}
      {notice === "created" ? <Note text="Member added. They sign in with that email and password. The role is active. They can change the email and password in Settings." /> : null}
      {notice === "resent" ? <Note text="Invitation emailed again." /> : null}
      {notice === "revoked" ? <Note text="Invitation revoked." /> : null}
      {notice === "deleted" ? <Note text="Access removed. Their past records stay. They can no longer sign in." /> : null}
      {notice === "restored" ? <Note text="Access restored. They can sign in again and are on every project." /> : null}
      {error ? <p className="text-sm text-[#8a4032]">{error.message}</p> : null}
      {members.length === 0 ? (
        <p className="rounded-[22px] border border-[#e6e1d8] bg-white p-5 text-sm text-[#8a857c]">No members are visible to this account.</p>
      ) : (
        <ul className="divide-y divide-[#f0ece6] rounded-[22px] border border-[#e6e1d8] bg-white px-5">
          {members.map((person) => (
            <li key={person.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                {session.role === "admin" ? (
                  <Link href={`/people/${person.id}`} className="font-medium underline-offset-4 hover:underline">{person.full_name}</Link>
                ) : (
                  <p className="font-medium">{person.full_name}</p>
                )}
                <p className="text-sm text-[#6f6b64]">{person.email || "No email saved"}</p>
              </div>
              <div className="flex items-center gap-3">
                <p className="text-sm text-[#6f6b64]">
                  {roleLabel[person.role] ?? person.role}
                  {person.active ? "" : " · Inactive"}
                </p>
                {session.role === "admin" && person.id !== currentUserId ? <DeleteMemberButton userId={person.id} name={person.full_name} /> : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      {session.role === "admin" ? (
        <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
          <h2 className="text-lg font-semibold">Invitations</h2>
          {missingInvites ? <InviteSetup href={sqlEditor} /> : invitations.error ? (
            <p className="mt-3 text-sm leading-6 text-[#8a4032]">{invitations.error.message}</p>
          ) : (invitations.data ?? []).length === 0 ? (
            <p className="mt-3 text-sm text-[#8a857c]">No invitations have been saved.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[#f0ece6]">
              {(invitations.data ?? []).map((invitation) => (
                <li key={invitation.id} className="space-y-2 py-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-medium">{invitation.full_name}</p>
                      <p className="text-[#6f6b64]">{invitation.email} · {roleLabel[invitation.role] ?? invitation.role}</p>
                    </div>
                    <p className="capitalize text-[#6f6b64]">{invitation.status}</p>
                  </div>
                  <InvitationActions id={invitation.id} status={invitation.status} link={invitation.status === "pending" ? invitation.manual_link : null} name={invitation.full_name} />
                </li>
              ))}
            </ul>
          )}
        </article>
      ) : null}

      {session.role === "admin" && removed.length > 0 ? (
        <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
          <h2 className="text-lg font-semibold">Removed access</h2>
          <ul className="mt-3 divide-y divide-[#f0ece6]">
            {removed.map((person) => (
              <li key={person.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="font-medium">{person.full_name}</p>
                  <p className="text-[#6f6b64]">{person.email || "No email saved"}</p>
                </div>
                <RestoreMemberButton userId={person.id} name={person.full_name} />
              </li>
            ))}
          </ul>
        </article>
      ) : null}
    </section>
  );
}

function sqlEditorUrl() {
  const env = getSupabaseEnv();
  if (!env) return "https://supabase.com/dashboard";
  const ref = new URL(env.url).hostname.split(".")[0];
  return `https://supabase.com/dashboard/project/${ref}/sql/new`;
}

function InviteSetup({ href }: { href: string }) {
  const steps = ["0004_operations.sql", "0005_material_returns.sql", "0006_material_return_rules.sql", "0007_client_ready.sql"];
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      <a href={href} target="_blank" rel="noreferrer" className="rounded-2xl bg-[#1c1c1a] px-4 py-4 text-white">
        <span className="block text-xs tracking-[0.14em] text-[#c4a574]">STEP 1</span>
        <span className="mt-1 block text-lg font-semibold">Open SQL editor</span>
      </a>
      {steps.map((file, index) => (
        <div key={file} className="rounded-2xl border border-[#e6e1d8] bg-[#f7f4ee] px-4 py-4">
          <span className="block text-xs tracking-[0.14em] text-[#8a857c]">STEP {index + 2}</span>
          <span className="mt-1 block font-semibold">{file}</span>
          <span className="mt-1 block text-sm text-[#6f6b64]">Run this file, then the next.</span>
        </div>
      ))}
    </div>
  );
}

function Note({ text }: { text: string }) {
  return <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#2f7d57]">{text}</p>;
}
