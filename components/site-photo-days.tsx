import { RemoveSitePhoto } from "@/components/site-photo-form";
import { displayDate } from "@/lib/format";
import type { SitePhoto } from "@/lib/site-photos";

export function SitePhotoDays({
  days,
  canUpload,
  projectId,
}: {
  days: { date: string; photos: SitePhoto[] }[];
  canUpload: boolean;
  projectId: string;
}) {
  return (
    <>
      {days.map((group) => (
        <article key={group.date} className="rounded-[22px] border border-[#e6e1d8] bg-white p-4 sm:p-5">
          <h3 className="flex items-baseline justify-between gap-3 text-base font-semibold">
            <span>{displayDate(group.date)}</span>
            <span className="text-xs font-normal text-[#8a857c]">{group.photos.length === 1 ? "1 photo" : `${group.photos.length} photos`}</span>
          </h3>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {group.photos.map((photo) => (
              <li key={photo.id} className="overflow-hidden rounded-2xl border border-[#f0ece6] bg-[#fbfaf7]">
                {photo.thumbUrl ? (
                  <a href={photo.fullUrl ?? photo.thumbUrl} target="_blank" rel="noreferrer" className="block bg-[#e7e2d8]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo.thumbUrl} alt={photo.description} loading="lazy" decoding="async" className="aspect-[4/3] w-full object-cover" />
                  </a>
                ) : (
                  <div className="grid aspect-[4/3] place-items-center bg-[#e7e2d8] text-xs text-[#8a857c]">Photo not available</div>
                )}
                <div className="space-y-1.5 p-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-medium text-[#1c1c1a]">{photo.time || "Time not set"}</span>
                    {photo.stage ? <span className="rounded-full bg-[#f3e6cf] px-2 py-0.5 text-[#8a6232]">{photo.stage}</span> : null}
                    {photo.zone ? <span className="rounded-full bg-[#ece8e1] px-2 py-0.5 text-[#5f5a52]">{photo.zone}</span> : null}
                  </div>
                  {photo.gps === "fix" && (photo.street || photo.place) ? (
                    <p className="text-xs leading-4 text-[#5f5a52]">
                      {photo.street || photo.place}
                      <span className="ml-1 text-[10px] text-[#a19c93]">© OpenStreetMap</span>
                    </p>
                  ) : null}
                  {photo.gps === "fix" && photo.lat !== null && photo.lng !== null ? (
                    <a
                      href={`https://www.google.com/maps?q=${photo.lat},${photo.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex text-xs text-[#2f7d57] underline underline-offset-2"
                    >
                      {`GPS ${photo.lat.toFixed(5)}, ${photo.lng.toFixed(5)}${photo.accuracy !== null ? ` ±${photo.accuracy} m` : ""} · Map`}
                    </a>
                  ) : photo.gps === "none" ? (
                    <p className="text-xs text-[#b42318]">GPS not available</p>
                  ) : null}
                  <p className="text-sm leading-5 text-[#1c1c1a]">{photo.description}</p>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs text-[#8a857c]">{photo.by ? `By ${photo.by}` : ""}</span>
                    {canUpload ? <RemoveSitePhoto id={photo.id} projectId={projectId} /> : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </article>
      ))}
    </>
  );
}
