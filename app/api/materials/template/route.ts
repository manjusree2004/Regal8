import { NextResponse } from "next/server";
import { datedName, nameHeader } from "@/lib/file-name";
import { todayIso } from "@/lib/format";
import { buildTemplateWorkbook } from "@/lib/price-workbook";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const session = await loadStudioSession();
  if (!session.signedIn) return new NextResponse("Sign in required", { status: 401 });
  const file = await buildTemplateWorkbook();
  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": nameHeader(datedName(todayIso(), "Materials price template", ".xlsx")),
    },
  });
}
