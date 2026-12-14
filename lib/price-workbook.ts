import ExcelJS from "exceljs";
import { increasePercent, templateLines, templateNote, templateSuppliers } from "@/lib/price-template-data";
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

export async function buildTemplateWorkbook() {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "REGAL 8";
  const cover = workbook.addWorksheet("Read me");
  cover.addRow([templateNote]);
  cover.addRow(["Uploading this file records prices only. It does not add stock and it does not replace older prices."]);
  cover.addRow(["White tile glue 20 kg and grey tile glue 25 kg stay separate because the specification is different."]);
  cover.addRow(["Gypsum powder at 17 and 18 is the same material with two observed rates."]);
  cover.getColumn(1).width = 110;

  const list = workbook.addWorksheet("Price list");
  list.addRow([
    "Material Code", "Material Name", "Category", "Brand", "Specification / Size", "Unit",
    "Supplier", "Base Price", "Minimum Price", "Maximum Price", "Currency",
    "Last Updated", "Source Reference", "Verification Status",
  ]);
  for (const line of templateLines) {
    const single = line.rate !== null && line.lowest === null;
    list.addRow([
      "",
      line.name,
      "",
      "",
      line.specification,
      line.unit,
      line.supplier,
      single ? line.rate : "",
      line.lowest ?? "",
      line.highest ?? "",
      "AED",
      "2026-12-10",
      line.source,
      line.lowest !== null && line.rate === null
        ? "Observed range. Supplier was not named in the extract."
        : "Preliminary. Not a complete audit.",
    ]);
  }
  list.columns.forEach((column) => { column.width = 22; });

  const invoices = workbook.addWorksheet("Invoice lines");
  invoices.addRow(["Item", "Specification / Size", "Supplier", "Qty", "Unit", "Rate", "Net", "Currency", "Source Reference", "Verification Status"]);
  for (const line of templateLines) {
    if (line.quantity === null || line.rate === null) continue;
    invoices.addRow([
      line.name, line.specification, line.supplier, line.quantity, line.unit, line.rate, line.net, "AED", line.source,
      "Selected invoice line, excluding VAT.",
    ]);
  }
  invoices.columns.forEach((column) => { column.width = 24; });

  const spread = workbook.addWorksheet("Price variation");
  spread.addRow(["Item", "Specification / Size", "Lowest price", "Highest price", "Increase", "Source Reference", "Verification Status"]);
  const ranges = new Map<string, (typeof templateLines)[number]>();
  for (const line of templateLines) {
    if (line.lowest === null || line.highest === null) continue;
    ranges.set(`${line.name}|${line.specification}`, line);
  }
  for (const line of ranges.values()) {
    const increase = increasePercent(line.lowest!, line.highest!);
    spread.addRow([
      line.name,
      line.specification,
      line.lowest,
      line.highest,
      increase === null ? "" : `${increase.toFixed(2)}%`,
      line.source,
      "Observed historical rates. Verify brand, specification, quantity and date before treating this as a benchmark.",
    ]);
  }
  spread.columns.forEach((column) => { column.width = 28; });

  const suppliers = workbook.addWorksheet("Suppliers");
  suppliers.addRow(["Supplier", "Category", "Source Reference"]);
  for (const supplier of templateSuppliers) {
    suppliers.addRow([supplier.name, supplier.categories, supplier.notes]);
  }
  suppliers.columns.forEach((column) => { column.width = 42; });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
