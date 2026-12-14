// Rows taken from Procurement_Preliminary_Report.pdf (10 Dec 2026).
// That report read selected invoices in WA Business (2).pdf, pages 1–68.
// It is not a complete audit. Amounts are AED and exclude VAT.
// Duplicate copies named in the report are not included here.

export const templateNote =
  "Invoice rates from the 10 Dec 2026 procurement report. Amounts are AED excluding VAT. The Benchmark sheet calculates lowest, highest, average and increase from Price history. A new rate typed there updates the comparison. One rate is not enough to compare.";

export type TemplateSupplier = { name: string; categories: string; notes: string };

export const templateSuppliers: TemplateSupplier[] = [
  { name: "Build Line Building Materials Trading LLC", categories: "Electrical, plumbing, hardware", notes: "WA Business (2), pages 1–13 and 21–25" },
  { name: "Media Building Materials Trading LLC", categories: "Cement", notes: "WA Business (2), page 15" },
  { name: "Cube Marble Trading LLC", categories: "Travertine", notes: "WA Business (2), pages 16–17" },
  { name: "Bawabt Al Naser Marble & Natural Stone Trading LLC", categories: "Natural stone", notes: "WA Business (2), pages 18 and 26" },
  { name: "Ceramica Concept FZC LLC", categories: "Sanitary fittings", notes: "WA Business (2), pages 19, 62 and 66" },
  { name: "Al Omran Building Materials LLC", categories: "Steel", notes: "WA Business (2), page 20" },
  { name: "Najm Almustaqbal Gypsum & Decor Works LLC", categories: "Gypsum", notes: "WA Business (2), page 38" },
  { name: "Build Mark Building Materials Trading LLC", categories: "Hardware", notes: "WA Business (2), page 68" },
  { name: "Al Maham Scaffolding LLC", categories: "Scaffolding", notes: "Payment receipt only, page 14. Not an item purchase." },
];

export type TemplateLine = {
  name: string;
  category: string;
  brand: string;
  specification: string;
  supplier: string;
  quantity: number | null;
  unit: string;
  rate: number | null;
  net: number | null;
  lowest: number | null;
  highest: number | null;
  source: string;
};

export const templateLines: TemplateLine[] = [
  { name: "OPC cement", category: "Cement", brand: "", specification: "", supplier: "Media Building Materials Trading LLC", quantity: 50, unit: "bag", rate: 15, net: 750, lowest: null, highest: null, source: "Page 15" },
  { name: "National cable 6 mm", category: "Electrical", brand: "", specification: "6 mm", supplier: "Build Line Building Materials Trading LLC", quantity: 1, unit: "roll", rate: 296, net: 296, lowest: null, highest: null, source: "Page 3" },
  { name: "National cable 2.5 mm", category: "Electrical", brand: "", specification: "2.5 mm", supplier: "Build Line Building Materials Trading LLC", quantity: 5, unit: "roll", rate: 148, net: 740, lowest: null, highest: null, source: "Pages 41–42" },
  { name: "Beige travertine", category: "Natural stone", brand: "", specification: "", supplier: "Cube Marble Trading LLC", quantity: 18.84, unit: "square_metre", rate: 70, net: 1318.8, lowest: null, highest: null, source: "Page 17" },
  { name: "Sunny marble", category: "Natural stone", brand: "", specification: "", supplier: "Bawabt Al Naser Marble & Natural Stone Trading LLC", quantity: 129.18, unit: "square_metre", rate: 42, net: 5425.56, lowest: null, highest: null, source: "Page 26" },
  { name: "Gypsum powder", category: "Gypsum", brand: "", specification: "", supplier: "Build Line Building Materials Trading LLC", quantity: 1, unit: "bag", rate: 17, net: 17, lowest: 17, highest: 18, source: "Page 67" },
  { name: "Gypsum powder", category: "Gypsum", brand: "", specification: "", supplier: "Build Line Building Materials Trading LLC", quantity: 1, unit: "bag", rate: 18, net: 18, lowest: 17, highest: 18, source: "Page 23" },
  { name: "White tile glue 20 kg", category: "Adhesives", brand: "", specification: "20 kg", supplier: "Build Line Building Materials Trading LLC", quantity: 20, unit: "bag", rate: 12, net: 240, lowest: null, highest: null, source: "Page 24" },
  { name: "Grey tile glue 25 kg", category: "Adhesives", brand: "", specification: "25 kg", supplier: "Build Line Building Materials Trading LLC", quantity: 2, unit: "bag", rate: 10.5, net: 21, lowest: null, highest: null, source: "Page 64" },
  { name: "National PVA primer 18 L", category: "Paints", brand: "", specification: "18 L", supplier: "Build Line Building Materials Trading LLC", quantity: 1, unit: "drum", rate: 47, net: 47, lowest: null, highest: null, source: "Page 54. The report text says PVA primer 18 L. The attached image says National PVA primer 18 L." },
  { name: "Masking tape 2 inch", category: "Hardware", brand: "", specification: "2 inch", supplier: "", quantity: null, unit: "", rate: null, net: null, lowest: 2, highest: 3, source: "Pages 47, 30" },
  { name: "GI box 3 x 3 Al Fanar", category: "Hardware", brand: "Al Fanar", specification: "3 x 3", supplier: "", quantity: null, unit: "", rate: null, net: null, lowest: 1.2, highest: 2, source: "Pages 47, 33" },
  { name: "GI folding wall angle", category: "Hardware", brand: "", specification: "", supplier: "", quantity: null, unit: "", rate: null, net: null, lowest: 2.5, highest: 3, source: "Pages 50, 51" },
  { name: "Lintel 200 x 50, 1.4 m", category: "Steel", brand: "", specification: "200 x 50, 1.4 m", supplier: "", quantity: null, unit: "", rate: null, net: null, lowest: 30, highest: 33, source: "Pages 6, 7" },
];

export type HistoryPoint = TemplateLine & { observed: number; kind: string };

export function historyPoints(): HistoryPoint[] {
  const points: HistoryPoint[] = [];
  for (const line of templateLines) {
    if (line.rate !== null) {
      points.push({ ...line, observed: line.rate, kind: "Invoice rate, excluding VAT" });
    } else if (line.lowest !== null && line.highest !== null) {
      points.push({ ...line, observed: line.lowest, quantity: null, net: null, kind: "Lowest rate named in the report" });
      points.push({ ...line, observed: line.highest, quantity: null, net: null, kind: "Highest rate named in the report" });
    }
  }
  return points;
}

export function materialCards() {
  const groups = new Map<string, TemplateLine[]>();
  for (const line of templateLines) {
    const key = `${line.name}|${line.specification}`;
    groups.set(key, [...(groups.get(key) ?? []), line]);
  }
  return [...groups.values()].map((lines) => {
    const first = lines[0];
    const rates = lines.map((line) => line.rate).filter((rate): rate is number => rate !== null);
    const lowest = rates.length > 1 ? Math.min(...rates) : first.lowest;
    const highest = rates.length > 1 ? Math.max(...rates) : first.highest;
    const single = rates.length === 1 && lowest === null;
    return { ...first, rate: single ? rates[0] : null, lowest, highest, quantity: null, net: null };
  });
}

export const reportExceptions: { document: string; pages: string; amount: number | null; other: number | null; treatment: string }[] = [
  { document: "04/INV/2026-3388", pages: "47, 58", amount: 37.8, other: null, treatment: "Exclude this duplicate copy." },
  { document: "04/INV/2026-3397", pages: "48, 61", amount: 68.25, other: null, treatment: "Exclude this duplicate copy." },
  { document: "Cube receipt / invoice 11209", pages: "16, 17", amount: null, other: null, treatment: "Match the payment to the invoice. Do not count it twice." },
  { document: "Bawabt quotation", pages: "18", amount: null, other: null, treatment: "Exclude from actual purchases unless it was invoiced." },
  { document: "Bawabt invoice 13783", pages: "26", amount: 5690, other: 5696.84, treatment: "Printed total differs from net plus printed VAT. Verify the adjustment." },
  { document: "Build Line invoice 3656", pages: "43–44", amount: null, other: null, treatment: "Combine the continuation pages into one invoice." },
  { document: "Identified duplicate exposure", pages: "", amount: 106.05, other: null, treatment: "No full vendor totals, VAT totals, or project totals are certified." },
];

export function purchaseLines() {
  return templateLines.filter((line) => line.quantity !== null && line.rate !== null);
}

export function variationLines() {
  const groups = new Map<string, TemplateLine>();
  for (const line of templateLines) {
    if (line.lowest === null || line.highest === null) continue;
    groups.set(`${line.name}|${line.specification}`, line);
  }
  return [...groups.values()];
}

export function increasePercent(lowest: number, highest: number) {
  if (!(lowest > 0) || !(highest >= lowest)) return null;
  return ((highest - lowest) / lowest) * 100;
}
