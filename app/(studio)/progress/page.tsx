import Link from "@/components/intent-link";
import { Momentum } from "@/components/momentum";
import { loadStudioMomentum } from "@/lib/command";

export const dynamic = "force-dynamic";

export default async function ProgressPage() {
  const data = await loadStudioMomentum();
  return (
    <section className="space-y-4">
      <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Studio progress</h1>
      <p className="max-w-2xl text-sm leading-6 text-[#6f6b64]">
        The percentage is completed tasks divided by all tasks you are allowed to see. Monthly counts are tasks marked complete in each month. No figure is estimated.
      </p>
      <Momentum
        percent={data.progressPercent}
        completed={data.tasksCompleted}
        open={data.tasksOpen}
        months={data.monthCounts}
        message={data.message}
        empty={!data.hasRecords}
      />
      <Link href="/" className="inline-block text-sm underline-offset-4 hover:underline">
        Back to the dashboard
      </Link>
    </section>
  );
}
