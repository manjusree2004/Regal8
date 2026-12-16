import { FileButton } from "@/components/file-button";
import Link from "@/components/intent-link";
import { PrintButton } from "@/components/print-button";
import { SaveFileLink } from "@/components/save-file-link";
import { displayDate } from "@/lib/format";
import { PdfPreview } from "@/components/pdf-preview";
import { loadReports } from "@/lib/reports";

export const dynamic = "force-dynamic";

// Report preview. Export (on Finance and Reports) opens this first, inside the app, so the
// report can be read before it is saved. Save PDF and CSV hand the file to the phone's share
// sheet (or download it on a computer); Back returns to the page Export was pressed on.
export default async function ReportPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; project?: string; back?: string }>;
}) {
  const params = await searchParams;
  const data = await loadReports(params);
  const query = new URLSearchParams({ from: data.from, to: data.to });
  if (data.projectId) query.set("project", data.projectId);
  // Only a page on this site, never another address.
  const back = params.back && /^\/(?![/\\])[^\s\\]*$/.test(params.back) ? params.back : `/reports?${query.toString()}`;
  const projectName = data.projects.find((project) => project.id === data.projectId)?.name ?? "All projects";
  const range = data.from === data.to ? displayDate(data.from) : `${displayDate(data.from)} to ${displayDate(data.to)}`;

  const actions = (
    <div className="flex flex-wrap gap-2 print:hidden">
      <Link href={back} className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm">
        ← Back
      </Link>
      <SaveFileLink href={`/reports/pdf?${query.toString()}`} className="inline-flex h-11 items-center rounded-full bg-[#1c1c1a] px-5 text-sm text-white">
        Save PDF
      </SaveFileLink>
      <FileButton href={`/reports/export?${query.toString()}`} className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm">
        CSV
      </FileButton>
      <span className="hidden lg:inline-flex"><PrintButton /></span>
    </div>
  );

  return (
    <section className="space-y-5">
      <div className="space-y-4 rounded-[22px] border border-[#e6e1d8] bg-white p-5">
        <div>
          <p className="text-xs tracking-[0.16em] text-[#8a857c]">REGAL 8 · REPORT PREVIEW</p>
          <h1 className="mt-1 text-[28px] font-semibold tracking-[-0.03em]">Studio report</h1>
          <p className="mt-1 text-sm text-[#6f6b64]">{range} · {projectName} · saved records only</p>
          <p className="mt-2 text-sm text-[#6f6b64] print:hidden">This is the PDF that will be saved. If it is right, press Save PDF.</p>
        </div>
        {actions}
      </div>
      <div className="mx-auto max-w-3xl rounded-[22px] border border-[#e6e1d8] bg-[#ece7df] p-3 sm:p-5">
        <PdfPreview src={`/reports/pdf?${query.toString()}`} />
      </div>
      <div className="rounded-[22px] border border-[#e6e1d8] bg-white p-4">{actions}</div>
    </section>
  );
}

