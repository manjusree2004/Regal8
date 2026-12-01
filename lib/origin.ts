import { networkInterfaces } from "node:os";
import { headers } from "next/headers";

function lanOrigin() {
  for (const list of Object.values(networkInterfaces())) {
    for (const net of list ?? []) {
      if (net.family === "IPv4" && !net.internal) return `http://${net.address}:3000`;
    }
  }
  return "";
}

export async function appOrigin() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
  const proto = headerList.get("x-forwarded-proto") ?? "http";
  return host ? `${proto}://${host}` : "";
}

export async function shareOrigin() {
  const current = await appOrigin();
  if (current && !/localhost|127\.0\.0\.1/.test(current)) return current;
  return lanOrigin() || current;
}
