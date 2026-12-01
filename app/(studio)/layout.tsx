import { StudioShell } from "@/components/studio-shell";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const session = await loadStudioSession();

  return (
    <StudioShell
      name={session.name ?? "Not signed in"}
      roleLabel={session.roleLabel ?? (session.configured ? "Sign in required" : "Database not connected")}
      initials={session.initials}
      signedIn={session.signedIn}
      userId={session.userId}
      notices={[]}
    >
      {children}
    </StudioShell>
  );
}
