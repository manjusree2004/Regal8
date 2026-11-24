"use client";

import { useEffect } from "react";

export function InviteHandoff() {
  useEffect(() => {
    if (window.location.pathname.startsWith("/auth/accept")) return;
    const hash = window.location.hash;
    const hashParams = new URLSearchParams(hash.replace(/^#/, ""));
    const searchParams = new URLSearchParams(window.location.search);
    const type = hashParams.get("type") || searchParams.get("type");
    const hasGrant = Boolean(hashParams.get("access_token") || searchParams.get("code") || searchParams.get("token_hash"));
    if (!hasGrant) return;
    if (type && type !== "invite" && type !== "recovery" && type !== "signup" && type !== "magiclink") return;
    const next = new URL("/auth/accept", window.location.origin);
    searchParams.forEach((value, key) => next.searchParams.set(key, value));
    window.location.replace(`${next.pathname}${next.search}${hash}`);
  }, []);

  return null;
}
