import { Suspense } from "react";
import { SettingsNav } from "@/components/settings-nav";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const session = await loadStudioSession();
  return (
    <div className="space-y-5">
      <Suspense fallback={null}>
        <SettingsNav admin={session.role === "admin"} signedIn={session.signedIn} />
      </Suspense>
      {children}
    </div>
  );
}
