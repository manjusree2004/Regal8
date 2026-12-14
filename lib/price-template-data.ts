// Rows taken from Procurement_Preliminary_Report.pdf (10 Dec 2026).
// That report read selected invoices in WA Business (2).pdf, pages 1–68.
// It is not a complete audit. Amounts are AED and exclude VAT.
// Duplicate copies named in the report are not included here.

export const templateNote =
  "Preliminary extract from the procurement report. Selected visible invoices only. Amounts are AED excluding VAT. A price range is not a confirmed overcharge.";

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
  { name: "OPC cement", specification: "", supplier: "Media Building Materials Trading LLC", quantity: 50, unit: "bag", rate: 15, net: 750, lowest: null, highest: null, source: "Page 15" },
  { name: "National cable 6 mm", specification: "6 mm", supplier: "Build Line Building Materials Trading LLC", quantity: 1, unit: "roll", rate: 296, net: 296, lowest: null, highest: null, source: "Page 3" },
  { name: "National cable 2.5 mm", specification: "2.5 mm", supplier: "Build Line Building Materials Trading LLC", quantity: 5, unit: "roll", rate: 148, net: 740, lowest: null, highest: null, source: "Pages 41–42" },
  { name: "Beige travertine", specification: "", supplier: "Cube Marble Trading LLC", quantity: 18.84, unit: "square_metre", rate: 70, net: 1318.8, lowest: null, highest: null, source: "Page 17" },
  { name: "Sunny marble", specification: "", supplier: "Bawabt Al Naser Marble & Natural Stone Trading LLC", quantity: 129.18, unit: "square_metre", rate: 42, net: 5425.56, lowest: null, highest: null, source: "Page 26" },
  { name: "Gypsum powder", specification: "", supplier: "Build Line Building Materials Trading LLC", quantity: 1, unit: "bag", rate: 17, net: 17, lowest: 17, highest: 18, source: "Page 67" },
  { name: "Gypsum powder", specification: "", supplier: "Build Line Building Materials Trading LLC", quantity: 1, unit: "bag", rate: 18, net: 18, lowest: 17, highest: 18, source: "Page 23" },
  { name: "White tile glue 20 kg", specification: "20 kg", supplier: "Build Line Building Materials Trading LLC", quantity: 20, unit: "bag", rate: 12, net: 240, lowest: null, highest: null, source: "Page 24" },
  { name: "Grey tile glue 25 kg", specification: "25 kg", supplier: "Build Line Building Materials Trading LLC", quantity: 2, unit: "bag", rate: 10.5, net: 21, lowest: null, highest: null, source: "Page 64" },
  { name: "National PVA primer 18 L", specification: "18 L", supplier: "Build Line Building Materials Trading LLC", quantity: 1, unit: "drum", rate: 47, net: 47, lowest: null, highest: null, source: "Page 54" },
  { name: "Masking tape 2 inch", specification: "2 inch", supplier: "", quantity: null, unit: "", rate: null, net: null, lowest: 2, highest: 3, source: "Pages 47, 30" },
  { name: "GI box 3 x 3 Al Fanar", specification: "3 x 3 Al Fanar", supplier: "", quantity: null, unit: "", rate: null, net: null, lowest: 1.2, highest: 2, source: "Pages 47, 33" },
  { name: "GI folding wall angle", specification: "", supplier: "", quantity: null, unit: "", rate: null, net: null, lowest: 2.5, highest: 3, source: "Pages 50, 51" },
  { name: "Lintel 200 x 50, 1.4 m", specification: "200 x 50, 1.4 m", supplier: "", quantity: null, unit: "", rate: null, net: null, lowest: 30, highest: 33, source: "Pages 6, 7" },
];

export function increasePercent(lowest: number, highest: number) {
  if (!(lowest > 0) || !(highest >= lowest)) return null;
  return ((highest - lowest) / lowest) * 100;
}
