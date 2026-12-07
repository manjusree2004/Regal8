"use client";

import { useEffect, useState } from "react";

export function CountUp({ value }: { value: string | number }) {
  const numeric = typeof value === "number" ? value : /^-?\d+$/.test(value) ? Number(value) : null;
  const [shown, setShown] = useState(numeric ?? 0);

  useEffect(() => {
    if (numeric === null) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setShown(numeric);
      return;
    }
    const duration = 720;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - progress) ** 3;
      setShown(Math.round(numeric * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [numeric]);

  if (numeric === null) return <>{value}</>;
  return <>{shown}</>;
}
