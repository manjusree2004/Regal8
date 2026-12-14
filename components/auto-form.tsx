"use client";

import type { ReactNode } from "react";

export function AutoForm({ action, className, children }: { action: string; className?: string; children: ReactNode }) {
  return (
    <form
      action={action}
      className={className}
      onChange={(event) => {
        if (event.target instanceof HTMLSelectElement) event.currentTarget.requestSubmit();
      }}
    >
      {children}
      <button className="sr-only">Search</button>
    </form>
  );
}
