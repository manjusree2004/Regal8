"use client";

import NextLink from "next/link";
import { useState, type ComponentProps } from "react";

type Props = ComponentProps<typeof NextLink>;

// Prefetch on intent, not on sight.
//
// With plain <Link>, every link on screen prefetched as soon as it was visible: the dashboard
// alone fired 45 background page renders (each with its own database reads), which took ~6 s
// to settle on a laptop and queued in front of the page the person actually clicked.
// Here nothing is fetched until the pointer rests on the link, a finger touches it, or it gets
// keyboard focus; then the FULL page (data included) is prefetched, typically 200-400 ms before
// the click lands. Pattern from the Next.js guide "Hover-triggered prefetch".
export default function IntentLink({ prefetch, onPointerEnter, onTouchStart, onFocus, ...rest }: Props) {
  const [intent, setIntent] = useState(false);
  // An explicit prefetch={false} from the caller always wins.
  const mode = prefetch === false ? false : intent ? true : false;

  return (
    <NextLink
      {...rest}
      prefetch={mode}
      onPointerEnter={(event) => {
        setIntent(true);
        onPointerEnter?.(event);
      }}
      onTouchStart={(event) => {
        setIntent(true);
        onTouchStart?.(event);
      }}
      onFocus={(event) => {
        setIntent(true);
        onFocus?.(event);
      }}
    />
  );
}
