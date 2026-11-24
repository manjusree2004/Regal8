import { DashboardBoard } from "@/components/dashboard-board";
import { loadCommandCentre } from "@/lib/command";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const data = await loadCommandCentre();
  const signedOut = data.session.configured && !data.session.signedIn;
  const offline = !data.session.configured;
  return (
    <div className="space-y-3">
      {!data.session.configured ? (
        <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#6f6b64]">
          Supabase is not connected. Figures stay empty until your records can be read. Nothing on this page is invented.
        </p>
      ) : null}
      {signedOut ? (
        <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#6f6b64]">
          Sign in to load the studio. This dashboard does not skip that check.
        </p>
      ) : null}
      {data.error ? (
        <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">{data.error}</p>
      ) : null}

      <DashboardBoard data={data} offline={offline || signedOut} />
    </div>
  );
}
