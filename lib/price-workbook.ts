import ExcelJS from "exceljs";
import { historyPoints, increasePercent, materialCards, purchaseLines, reportExceptions, templateLines, templateNote, templateSuppliers, variationLines } from "@/lib/price-template-data";
import { materialUnits } from "@/lib/material-options";

const unitValues = new Set<string>(materialUnits.map((unit) => unit.value));

export type PriceRow = {
  sheet: string;
  row: number;
  name: string;
  code: string;
  category: string;
  brand: string;
  specification: string;
  unit: string;
  supplier: string;
  basePrice: number | null;
  minimumPrice: number | null;
  maximumPrice: number | null;
  currency: string;
  quantity: number | null;
  source: string;
  verification: string;
  error: string;
};

const aliases: Record<string, keyof PriceRow | "skip"> = {
  "material code": "code",
  code: "code",
  "material name": "name",
  item: "name",
  name: "name",
  category: "category",
  brand: "brand",
  "specification / size": "specification",
  "specification/size": "specification",
  specification: "specification",
  spec: "specification",
  size: "specification",
  unit: "unit",
  supplier: "supplier",
  "base price": "basePrice",
  rate: "basePrice",
  "unit price": "basePrice",
  "minimum price": "minimumPrice",
  "lowest price": "minimumPrice",
  lowest: "minimumPrice",
  low: "minimumPrice",
  "maximum price": "maximumPrice",
  "highest price": "maximumPrice",
  highest: "maximumPrice",
  high: "maximumPrice",
  currency: "currency",
  "source reference": "source",
  "source page": "source",
  page: "source",
  pages: "source",
  "verification status": "verification",
  qty: "quantity",
  quantity: "quantity",
  increase: "skip",
  "increase %": "skip",
  spread: "skip",
  net: "skip",
};

function headerKey(value: unknown) {
  return String(value ?? "").replace(/\s+/g, " ").trim().toLowerCase();
}

function cellText(value: ExcelJS.CellValue) {
  if (value === null || value === undefined) return "";
  if (typeof value === "object" && value && "text" in value) return String(value.text ?? "").trim();
  if (typeof value === "object" && value && "result" in value) return cellText(value.result as ExcelJS.CellValue);
  return String(value).trim();
}

function cellNumber(value: ExcelJS.CellValue) {
  const text = cellText(value).replace(/,/g, "").replace(/%$/, "");
  if (!text) return null;
  const amount = Number(text);
  return Number.isFinite(amount) ? amount : Number.NaN;
}

export function mapUnit(raw: string) {
  const value = raw.trim().toLowerCase().replace(/\s+/g, " ");
  if (!value) return "";
  const mapped: Record<string, string> = {
    bag: "bag",
    bags: "bag",
    kg: "kg",
    kilogram: "kg",
    kilograms: "kg",
    tonne: "tonne",
    tonnes: "tonne",
    litre: "litre",
    litres: "litre",
    l: "litre",
    metre: "metre",
    metres: "metre",
    m: "metre",
    "m²": "square_metre",
    m2: "square_metre",
    sqm: "square_metre",
    "square metre": "square_metre",
    "square metres": "square_metre",
    square_metre: "square_metre",
    "square foot": "square_foot",
    "square feet": "square_foot",
    square_foot: "square_foot",
    "cubic foot": "cubic_foot",
    "cubic feet": "cubic_foot",
    cubic_foot: "cubic_foot",
    piece: "piece",
    pieces: "piece",
    roll: "roll",
    rolls: "roll",
    drum: "drum",
    drums: "drum",
  };
  const unit = mapped[value] ?? value;
  return unitValues.has(unit) ? unit : "";
}

export async function parseWorkbook(bytes: Buffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(bytes as unknown as ExcelJS.Buffer);
  const rows: PriceRow[] = [];
  workbook.eachSheet((sheet) => {
    if (/^(benchmark|notes|invoice lines|materials and values)$/i.test(sheet.name)) return;
    const header = sheet.getRow(1);
    const columns = new Map<number, keyof PriceRow | "skip">();
    header.eachCell((cell, index) => {
      const key = aliases[headerKey(cell.value)];
      if (key) columns.set(index, key);
    });
    const keys = [...columns.values()];
    const supplierSheet = !keys.includes("name") && keys.includes("supplier") && !keys.includes("basePrice");
    if (!keys.includes("name") && !supplierSheet) return;
    for (let index = 2; index <= sheet.rowCount; index += 1) {
      const line = sheet.getRow(index);
      const blank = [...columns.keys()].every((column) => !cellText(line.getCell(column).value));
      if (blank) continue;
      const row: PriceRow = {
        sheet: sheet.name,
        row: index,
        name: "",
        code: "",
        category: "",
        brand: "",
        specification: "",
        unit: "",
        supplier: "",
        basePrice: null,
        minimumPrice: null,
        maximumPrice: null,
        currency: "AED",
        quantity: null,
        source: "",
        verification: "",
        error: "",
      };
      for (const [column, key] of columns) {
        if (key === "skip") continue;
        const value = line.getCell(column).value;
        if (key === "basePrice" || key === "minimumPrice" || key === "maximumPrice" || key === "quantity") {
          const amount = cellNumber(value);
          if (Number.isNaN(amount)) row.error = "A price or quantity is not a number.";
          else row[key] = amount;
        } else if (
          key === "name" || key === "code" || key === "category" || key === "brand"
          || key === "specification" || key === "unit" || key === "supplier"
          || key === "currency" || key === "source" || key === "verification"
        ) {
          row[key] = cellText(value);
        }
      }
      if (supplierSheet) {
        if (!row.supplier) row.error = "Supplier name is missing.";
        else row.verification = "Supplier register";
      } else if (!row.name) row.error = "Material name is missing.";
      else if (row.unit && !mapUnit(row.unit)) row.error = `Unit “${row.unit}” is not one the store can keep.`;
      else if (row.basePrice !== null && row.basePrice < 0) row.error = "Price cannot be negative.";
      else if (row.minimumPrice !== null && row.maximumPrice !== null && row.maximumPrice < row.minimumPrice) {
        row.error = "Highest price is below the lowest price.";
      } else if (row.basePrice === null && row.minimumPrice === null && row.maximumPrice === null) {
        row.error = "No price was found on this row.";
      }
      if (row.unit) row.unit = mapUnit(row.unit);
      rows.push(row);
    }
  });
  const seen = new Map<string, string>();
  for (const row of rows) {
    if (row.error) continue;
    const key = [row.name, row.specification, row.supplier, row.unit, row.basePrice ?? "", row.minimumPrice ?? "", row.maximumPrice ?? ""].join("|").toLowerCase();
    const first = seen.get(key);
    if (first) row.error = `Same values as ${first}.`;
    else seen.set(key, `${row.sheet} row ${row.row}`);
  }
  return rows;
}

function styleHeader(sheet: ExcelJS.Worksheet) {
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: "FF1C1C1A" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3E6D4" } };
  header.alignment = { vertical: "middle", wrapText: true };
  header.height = 22;
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sheet.columnCount } };
}

export async function buildTemplateWorkbook() {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "REGAL 8";
  const cards = materialCards();
  const history = historyPoints();
  const bought = purchaseLines();
  const ranges = variationLines();

  const values = workbook.addWorksheet("Materials and values");
  values.addRow(["Item", "Supplier", "Qty", "Unit", "Value", "Net", "Page"]);
  for (const line of bought) {
    values.addRow([line.name, line.supplier, line.quantity, line.unit, line.rate, line.net, line.source]);
  }
  const gap = values.addRow([]);
  values.addRow(["Initial price variation findings"]);
  const rangeHeader = values.addRow(["Item", "Lowest price", "Highest price", "Increase", "Pages"]);
  for (const line of ranges) {
    const increase = increasePercent(line.lowest!, line.highest!);
    values.addRow([line.name, line.lowest, line.highest, increase === null ? "" : increase / 100, line.source]);
  }
  values.addRow([]);
  values.addRow(["Other figures from the procurement report"]);
  const extraHeader = values.addRow(["Document", "Pages", "Amount AED", "Other amount AED", "Treatment"]);
  for (const row of reportExceptions) {
    values.addRow([row.document, row.pages, row.amount ?? "", row.other ?? "", row.treatment]);
  }
  values.getColumn(5).numFmt = "0.00";
  values.getColumn(6).numFmt = "#,##0.00";
  values.getColumn(4).numFmt = "0.00%";
  values.columns.forEach((column, index) => { column.width = index === 0 || index === 1 || index === 4 ? 42 : 18; });
  for (const row of [values.getRow(1), rangeHeader, extraHeader]) {
    row.font = { bold: true, color: { argb: "FF1C1C1A" } };
    row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3E6D4" } };
  }
  void gap;

  const list = workbook.addWorksheet("Price list");
  list.addRow([
    "Material Code", "Material Name", "Category", "Brand", "Specification / Size", "Unit",
    "Supplier", "Base Price", "Minimum Price", "Maximum Price", "Currency",
    "Last Updated", "Source Reference", "Verification Status",
  ]);
  for (const line of cards) {
    const spread = line.lowest !== null && line.highest !== null && line.highest > line.lowest;
    list.addRow([
      "",
      line.name,
      line.category,
      line.brand,
      line.specification,
      line.unit,
      line.supplier,
      line.rate ?? "",
      spread ? line.lowest : "",
      spread ? line.highest : "",
      "AED",
      "2026-12-10",
      line.source,
      spread ? "Two or more rates. Compare on the Benchmark sheet." : "One invoice rate. A second rate is needed before an increase can be calculated.",
    ]);
  }
  list.columns.forEach((column, index) => { column.width = index === 6 ? 46 : 20; });
  [8, 9, 10].forEach((column) => { list.getColumn(column).numFmt = "0.00"; });
  styleHeader(list);

  const points = workbook.addWorksheet("Price history");
  points.addRow(["Item", "Specification / Size", "Category", "Unit", "Supplier", "Rate", "Qty", "Currency", "Last Updated", "Source Reference", "Verification Status"]);
  for (const point of history) {
    points.addRow([
      point.name,
      point.specification,
      point.category,
      point.unit,
      point.supplier,
      point.observed,
      point.quantity ?? "",
      "AED",
      "2026-12-10",
      point.source,
      point.kind,
    ]);
  }
  points.columns.forEach((column, index) => { column.width = index === 4 ? 46 : 22; });
  points.getColumn(6).numFmt = "0.00";
  styleHeader(points);

  const bench = workbook.addWorksheet("Benchmark");
  bench.addRow(["Item", "Specification / Size", "Category", "Rates found", "Lowest price", "Highest price", "Average", "Increase", "Next quote"]);
  cards.forEach((line, index) => {
    const row = index + 2;
    const rates = history.filter((point) => point.name === line.name && point.specification === line.specification).map((point) => point.observed);
    const lowest = rates.length ? Math.min(...rates) : null;
    const highest = rates.length ? Math.max(...rates) : null;
    const average = rates.length ? rates.reduce((sum, rate) => sum + rate, 0) / rates.length : null;
    const increase = lowest !== null && highest !== null ? increasePercent(lowest, highest) : null;
    const enough = rates.length >= 2 && increase !== null && increase > 0;
    bench.addRow([
      line.name,
      line.specification,
      line.category,
      { formula: `COUNTIFS('Price history'!A:A,A${row},'Price history'!B:B,B${row})`, result: rates.length },
      { formula: `IF(D${row}<1,"",MINIFS('Price history'!F:F,'Price history'!A:A,A${row},'Price history'!B:B,B${row}))`, result: lowest ?? "" },
      { formula: `IF(D${row}<1,"",MAXIFS('Price history'!F:F,'Price history'!A:A,A${row},'Price history'!B:B,B${row}))`, result: highest ?? "" },
      { formula: `IF(D${row}<1,"",AVERAGEIFS('Price history'!F:F,'Price history'!A:A,A${row},'Price history'!B:B,B${row}))`, result: average ?? "" },
      { formula: `IF(OR(D${row}<2,E${row}="",E${row}<=0),"",(F${row}-E${row})/E${row})`, result: enough ? increase / 100 : "" },
      { formula: `IF(D${row}<2,"Insufficient price history","Flag a quote above "&TEXT(F${row},"0.00"))`, result: enough && highest !== null ? `Flag a quote above ${highest.toFixed(2)}` : "Insufficient price history" },
    ]);
  });
  bench.getColumn(5).numFmt = "0.00";
  bench.getColumn(6).numFmt = "0.00";
  bench.getColumn(7).numFmt = "0.00";
  bench.getColumn(8).numFmt = "0.00%";
  bench.columns.forEach((column, index) => { column.width = index === 8 ? 36 : 24; });
  styleHeader(bench);

  const invoices = workbook.addWorksheet("Invoice lines");
  invoices.addRow(["Item", "Category", "Specification / Size", "Supplier", "Qty", "Unit", "Rate", "Net", "Currency", "Source Reference", "Verification Status"]);
  for (const line of templateLines) {
    if (line.quantity === null || line.rate === null) continue;
    invoices.addRow([
      line.name, line.category, line.specification, line.supplier, line.quantity, line.unit, line.rate, line.net, "AED", line.source,
      "Selected invoice line, excluding VAT.",
    ]);
  }
  invoices.getColumn(7).numFmt = "0.00";
  invoices.getColumn(8).numFmt = "#,##0.00";
  invoices.columns.forEach((column, index) => { column.width = index === 3 ? 46 : 20; });
  styleHeader(invoices);

  const suppliers = workbook.addWorksheet("Suppliers");
  suppliers.addRow(["Supplier", "Category", "Source Reference"]);
  for (const supplier of templateSuppliers) {
    suppliers.addRow([supplier.name, supplier.categories, supplier.notes]);
  }
  suppliers.columns.forEach((column) => { column.width = 46; });
  styleHeader(suppliers);

  const notes = workbook.addWorksheet("Notes");
  notes.addRow([templateNote]);
  notes.addRow(["White tile glue 20 kg and grey tile glue 25 kg stay on separate rows because the pack size is different."]);
  notes.addRow(["Gypsum powder at 17 and 18 is one material. Both rates are on Price history, so Benchmark calculates 5.88%."]);
  notes.addRow(["Uploading this workbook records prices. It does not add the old invoices into stock."]);
  notes.getColumn(1).width = 120;

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
