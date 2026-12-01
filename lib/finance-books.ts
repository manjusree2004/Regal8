export const ownerBooksDescription = "Owner books";

export function encodeOwnerBooks(spent: number, received: number) {
  return `spent:${spent.toFixed(2)};received:${received.toFixed(2)}`;
}

export function decodeOwnerBooks(value: string | null | undefined) {
  if (!value) return null;
  const match = /^spent:(\d+\.\d{2});received:(\d+\.\d{2})$/.exec(value.trim());
  if (!match) return null;
  return { spent: Number(match[1]), received: Number(match[2]) };
}
