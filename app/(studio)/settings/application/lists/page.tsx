import { saveStudioOption } from "@/app/actions/studio-options";
import {
  SettingsBanner,
  SettingsCrumb,
  SettingsDenied,
  SettingsHeading,
  primaryButton,
  quietButton,
} from "@/components/settings-chrome";
import { settingsNotice } from "@/lib/settings-notice";
import { loadStudioSession } from "@/lib/studio";
import { loadStudioList, studioListKeys, studioListMeta } from "@/lib/studio-options";

export const dynamic = "force-dynamic";

const field = "h-11 min-w-0 flex-1 rounded-xl border border-[#e6e1d8] bg-white px-3 text-sm text-[#1c1c1a]";

export default async function StudioListsPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; error?: string }>;
}) {
  const query = await searchParams;
  const session = await loadStudioSession();
  if (!session.signedIn) return <SettingsDenied message="Sign in to open these lists." />;
  if (session.role !== "admin") return <SettingsDenied message="Only an admin can change these lists." />;

  const lists = await Promise.all(studioListKeys.map(async (key) => ({ key, ...(await loadStudioList(key)) })));
  const ready = lists.every((list) => list.ready);
  const loadError = lists.find((list) => list.error)?.error ?? null;

  return (
    <section className="w-full min-w-0">
      <SettingsCrumb items={[{ href: "/settings", label: "Settings" }, { href: "/settings/application", label: "General settings" }, { label: "Business lists" }]} />
      <SettingsHeading
        title="Business lists"
        note="Add, rename, or switch off a value. Records already saved keep the name they were given."
      />
      <SettingsBanner notice={settingsNotice(query.notice)} error={query.error ?? loadError ?? undefined} />
      {ready ? null : (
        <p className="mt-4 rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm leading-6 text-[#6f6b64]">
          These lists are not on the database yet. Run migration 0024 once in Supabase. Until then, the forms keep the built-in values shown below.
        </p>
      )}
      <div className="mt-4 space-y-4">
        {lists.map((list) => {
          const meta = studioListMeta[list.key];
          return (
            <section key={list.key} className="rounded-2xl border border-[#e6e1d8] bg-white p-4">
              <h2 className="text-lg font-semibold">{meta.title}</h2>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-[#6f6b64]">{meta.note}</p>
              {list.rows.length === 0 ? <p className="mt-3 text-sm text-[#8a857c]">Nothing is on this list yet.</p> : null}
              <ul className="mt-3 divide-y divide-[#f0ece6]">
                {list.rows.map((row) => (
                  <li key={row.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
                    <form action={saveStudioOption} className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                      <input type="hidden" name="listKey" value={list.key} />
                      <input type="hidden" name="id" value={row.id} />
                      <input name="name" defaultValue={row.name} aria-label={meta.title} disabled={!ready || row.protected} className={field} />
                      {row.protected ? <span className="text-xs text-[#8a857c]">Kept for site photos</span> : null}
                      {!row.active ? <span className="text-xs text-[#8a857c]">Off</span> : null}
                      {ready && !row.protected ? (
                        <div className="flex flex-wrap gap-2">
                          <button name="intent" value="rename" className={primaryButton}>Save</button>
                          <button name="intent" value={row.active ? "deactivate" : "activate"} className={quietButton}>
                            {row.active ? "Switch off" : "Switch on"}
                          </button>
                          <button name="intent" value="delete" className={quietButton}>Delete</button>
                        </div>
                      ) : null}
                    </form>
                  </li>
                ))}
              </ul>
              {ready ? (
                <form action={saveStudioOption} className="mt-3 flex flex-col gap-2 border-t border-[#f0ece6] pt-3 sm:flex-row">
                  <input type="hidden" name="listKey" value={list.key} />
                  <input name="name" placeholder="New name" aria-label={`Add to ${meta.title}`} className={field} />
                  <button name="intent" value="add" className={primaryButton}>Add</button>
                </form>
              ) : null}
            </section>
          );
        })}
      </div>
    </section>
  );
}
