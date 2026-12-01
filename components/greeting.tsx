"use client";

export function Greeting() {
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return <p className="text-sm text-[#6f6b64] sm:text-base">{hello},</p>;
}
