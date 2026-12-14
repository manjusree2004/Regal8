export const materialCategories = [
  "Blocks",
  "Cement",
  "Tiles",
  "Stair tiles",
  "Spot lights",
  "Chandlier",
  "LED strips",
  "Mirrors",
  "Bathroom fixtures",
] as const;

export const materialUnits = [
  { value: "bag", label: "Bags" },
  { value: "kg", label: "Kilograms" },
  { value: "tonne", label: "Tonnes" },
  { value: "litre", label: "Litres" },
  { value: "metre", label: "Metres" },
  { value: "square_metre", label: "Square metres (m²)" },
  { value: "square_foot", label: "Square feet" },
  { value: "cubic_foot", label: "Cubic feet" },
  { value: "piece", label: "Pieces" },
  { value: "roll", label: "Rolls" },
  { value: "drum", label: "Drums" },
] as const;

export const movementKinds = [
  { value: "receipt", label: "Received" },
  { value: "issue", label: "Issued to project" },
  { value: "damage", label: "Damaged" },
  { value: "waste", label: "Wasted" },
  { value: "adjustment", label: "Adjustment" },
  { value: "return", label: "Returned to stock" },
] as const;

export function unitLabel(unit: string) {
  return materialUnits.find((item) => item.value === unit)?.label ?? unit;
}

export function kindLabel(kind: string) {
  return movementKinds.find((item) => item.value === kind)?.label ?? kind;
}
