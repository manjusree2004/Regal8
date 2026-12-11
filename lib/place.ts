import "server-only";

// Street address for a GPS position, for the site-photo stamp ("Marina Walk, Dubai Marina, Dubai").
// Source: OpenStreetMap's free Nominatim service, called from the server only. Its rules: at most
// one request a second, an app name in the User-Agent, results cached, and the map data credited
// as "© OpenStreetMap contributors" wherever an address is shown.
// A street is named only when its line (or the building that carries it) is within 100 m of the
// photo; otherwise the stamp shows the area and city without a street. The address is a label for
// people; the GPS numbers stay the evidence.

export type Place = { title: string; street: string; road: string; metres: number | null };

const nearEnough = 100;
const cache = new Map<string, Place | null>();
let queue: Promise<unknown> = Promise.resolve();
let lastCall = 0;

type Geometry = { type: string; coordinates: unknown };
type Reply = { address?: Record<string, unknown>; geojson?: Geometry };

function clean(value: unknown) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
}

function unique(parts: string[]) {
  const seen = new Set<string>();
  return parts.filter((part) => {
    const key = part.toLowerCase();
    if (!part || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Shortest distance in metres from the photo to a point, line or outline (flat-earth maths, exact
// enough within a few hundred metres).
export function distanceTo(lat: number, lng: number, geometry: Geometry | undefined): number | null {
  if (!geometry) return null;
  const k = 111_320;
  const cx = Math.cos((lat * Math.PI) / 180);
  const project = ([x, y]: number[]) => [(x - lng) * k * cx, (y - lat) * k];
  const segment = (a: number[], b: number[]) => {
    const [ax, ay] = project(a);
    const [bx, by] = project(b);
    const dx = bx - ax;
    const dy = by - ay;
    const length = dx * dx + dy * dy;
    const t = length === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / length));
    return Math.hypot(ax + t * dx, ay + t * dy);
  };
  const line = (points: number[][]) =>
    points.length === 1 ? Math.hypot(...project(points[0])) : Math.min(...points.slice(1).map((point, index) => segment(points[index], point)));
  const c = geometry.coordinates as never;
  switch (geometry.type) {
    case "Point":
      return Math.hypot(...project(c));
    case "LineString":
    case "MultiPoint":
      return line(c);
    case "MultiLineString":
    case "Polygon":
      return Math.min(...(c as number[][][]).map(line));
    case "MultiPolygon":
      return Math.min(...(c as number[][][][]).flat().map(line));
    default:
      return null;
  }
}

function roadOf(address: Record<string, unknown>) {
  return clean(address.road ?? address.pedestrian ?? address.footway ?? address.highway);
}

export function formatPlace(address: Record<string, unknown>, road: string, metres: number | null, withHouse = false): Place | null {
  const house = withHouse ? clean(address.house_number) : "";
  const area = clean(address.neighbourhood ?? address.residential ?? address.quarter);
  const suburb = clean(address.suburb ?? address.city_district);
  const emirate = clean(address.state).replace(/ Emirate$/i, "");
  const city = clean(address.city ?? address.town ?? address.village) || emirate;
  const country = clean(address.country);
  const street = unique([house && road ? `${house} ${road}` : road, area, suburb, city, emirate]).join(", ");
  const title = unique([suburb || area, city, country]).join(", ");
  if (!street && !title) return null;
  return { title: title.slice(0, 160), street: street.slice(0, 160), road, metres: metres === null ? null : Math.round(metres) };
}

// One call to Nominatim at a time, at least 1.1 s apart, across everyone using this server.
function ask(lat: number, lng: number, zoom: number): Promise<Reply | null> {
  const run = queue.then(async () => {
    const wait = lastCall + 1100 - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    lastCall = Date.now();
    try {
      const url =
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(6)}&lon=${lng.toFixed(6)}` +
        `&zoom=${zoom}&addressdetails=1&polygon_geojson=1&polygon_threshold=0.00005&accept-language=en`;
      const response = await fetch(url, {
        headers: { "User-Agent": "REGAL8-studio-app/1.0 (site photo stamp)" },
        signal: AbortSignal.timeout(6000),
        cache: "no-store",
      });
      return response.ok ? ((await response.json()) as Reply) : null;
    } catch {
      return null;
    }
  });
  queue = run.catch(() => null);
  return run;
}

export async function lookupPlace(lat: number, lng: number): Promise<Place | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  // About 11 m: photos taken around the same spot share one lookup.
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  if (cache.has(key)) return cache.get(key) ?? null;
  // Zoom 18 finds the nearest building or road; when that carries no street within 100 m,
  // zoom 17 asks for the nearest street itself.
  const near = await ask(lat, lng, 18);
  if (!near?.address) return null;
  let road = roadOf(near.address);
  let metres = road ? distanceTo(lat, lng, near.geojson) : null;
  let withHouse = true;
  if (!road || metres === null || metres > nearEnough) {
    road = "";
    metres = null;
    withHouse = false;
    const street = await ask(lat, lng, 17);
    const found = street?.address ? roadOf(street.address) : "";
    const gap = found ? distanceTo(lat, lng, street?.geojson) : null;
    if (found && gap !== null && gap <= nearEnough) {
      road = found;
      metres = gap;
    }
  }
  const place = formatPlace(near.address, road, metres, withHouse);
  if (cache.size > 500) cache.clear();
  cache.set(key, place);
  return place;
}
