import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default function AdjustPage() {
  redirect("/materials?record=adjust");
}
