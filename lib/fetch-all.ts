// Supabase (PostgREST) returns at most a fixed number of rows per request (1000 by default).
// A total built from one plain request silently stops counting at that limit. fetchAll reads
// every row: the first request also asks for the exact row count, so a table that fits in one
// page still costs a single round trip; larger tables fetch their remaining pages in parallel.
//
// The query passed in must select with { count: "exact" } and end with a stable order
// (for example .order("id")) so pages do not overlap or skip rows.

type RangeResult<T> = {
  data: T[] | null;
  error: { message: string } | null;
  count?: number | null;
};

type Rangeable<T> = {
  range(from: number, to: number): PromiseLike<RangeResult<T>>;
};

const firstPage = 1000;

export async function fetchAll<T>(query: () => Rangeable<T>): Promise<{ data: T[] | null; error: { message: string } | null }> {
  const first = await query().range(0, firstPage - 1);
  if (first.error) return { data: null, error: first.error };
  const rows = [...(first.data ?? [])];
  const total = typeof first.count === "number" ? first.count : rows.length;
  // The server may cap pages below what we asked for; step by what it actually returned.
  const step = rows.length;
  if (step === 0 || rows.length >= total) return { data: rows, error: null };

  const starts: number[] = [];
  for (let start = step; start < total; start += step) starts.push(start);
  const pages = await Promise.all(starts.map((start) => query().range(start, start + step - 1)));
  for (const page of pages) {
    if (page.error) return { data: null, error: page.error };
    rows.push(...(page.data ?? []));
  }
  return { data: rows, error: null };
}
