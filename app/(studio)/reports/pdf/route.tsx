import { renderToBuffer } from "@react-pdf/renderer";
import { NextResponse } from "next/server";
import { ReportDocument } from "@/components/report-document";
import { loadReports } from "@/lib/reports";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const data = await loadReports({
    from: url.searchParams.get("from") ?? undefined,
    to: url.searchParams.get("to") ?? undefined,
    project: url.searchParams.get("project") ?? undefined,
  });
  if (!data.signedIn) return NextResponse.json({ error: "Sign in is required." }, { status: 401 });
  const buffer = await renderToBuffer(<ReportDocument data={data} />);
  const name = data.from === data.to ? `regal-daily-${data.from}.pdf` : `regal-report-${data.from}-to-${data.to}.pdf`;
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${name}"`,
    },
  });
}
