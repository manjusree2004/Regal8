"use client";

import { useState } from "react";

export function FileField({
  name,
  accept,
  multiple,
  required,
  label,
}: {
  name: string;
  accept: string;
  multiple?: boolean;
  required?: boolean;
  label: string;
}) {
  const [text, setText] = useState(label);

  return (
    <label className="flex h-12 cursor-pointer items-center justify-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white">
      <span className="truncate">{text}</span>
      <input
        name={name}
        type="file"
        accept={accept}
        multiple={multiple}
        required={required}
        className="sr-only"
        onChange={(event) => {
          const files = event.target.files;
          if (!files || files.length === 0) setText(label);
          else setText(files.length === 1 ? files[0].name : `${files.length} files chosen`);
        }}
      />
    </label>
  );
}
