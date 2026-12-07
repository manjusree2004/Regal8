import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function IssuePage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const { project } = await searchParams;
  redirect(project ? `/materials?record=issue&project=${encodeURIComponent(project)}` : "/materials?record=issue");
}
