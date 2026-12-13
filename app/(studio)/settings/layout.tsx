import { Suspense } from "react";
import { SettingsNav } from "@/components/settings-nav";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const session = await loadStudioSession();
  return (
    <div className="lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start lg:gap-12">
      <Suspense fallback={null}>
        <SettingsNav admin={session.role === "admin"} signedIn={session.signedIn} />
      </Suspense>
      <div className="mt-8 min-w-0 lg:mt-0">{children}</div>
    </div>
  );
}
