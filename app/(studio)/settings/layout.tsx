export const dynamic = "force-dynamic";

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full min-w-0 max-w-[1080px]">{children}</div>;
}
