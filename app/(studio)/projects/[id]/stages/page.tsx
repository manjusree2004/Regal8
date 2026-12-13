import Link from "@/components/intent-link";
import { notFound } from "next/navigation";
import { WorkStagesPanel } from "@/components/work-stages-panel";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

export default async function ProjectStagesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ add?: string; notice?: string; error?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const session = await loadStudioSession();
  if (!session.signedIn) return <p className="text-sm text-[#6f6b64]">Sign in to open this project.</p>;
  const supabase = await createClient();
  const project = await supabase!.from("projects").select("id, name, code").eq("id", id).maybeSingle();
  if (project.error) return <p className="text-sm text-[#8a4032]">{project.error.message}</p>;
  if (!project.data) notFound();
  const canManage = session.role === "admin" || session.role === "supervisor";
  const label = project.data.code ? `${project.data.code} · ${project.data.name}` : project.data.name;

  return (
    <section className="space-y-4">
      <p className="text-sm text-[#6f6b64]">
        <Link href={`/projects/${id}?tab=tasks`} className="hover:underline">{label}</Link>
        <span> / Work stage</span>
      </p>
      <div>
        <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Work stage</h1>
        <p className="mt-1 text-sm text-[#6f6b64]">Open a stage for its activities and site reports.</p>
      </div>
      <WorkStagesPanel projectId={id} canManage={canManage} add={query.add} notice={query.notice} error={query.error} />
    </section>
  );
}
