// The live database's payment notices were installed from a copy whose UTF-8 was read as
// Mac Roman, so its "·" separator (bytes C2 B7) became "¬∑": people saw "PAY-0011 ¬∑ paid".
// supabase/migrations/0004 and 0007 in this repo are correct; until the live functions are
// re-applied, every notice is cleaned here before it is shown or pushed.
export function cleanNoticeText<T extends string | null | undefined>(text: T): T {
  return (typeof text === "string" ? text.replaceAll("¬∑", "·") : text) as T;
}
