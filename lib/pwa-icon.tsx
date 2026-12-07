import { ImageResponse } from "next/og";

export function pwaIcon(size: number) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "#1c1c1a",
          color: "#f7f4ee",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: Math.round(size * 0.34),
          fontWeight: 600,
          letterSpacing: -2,
        }}
      >
        R8
      </div>
    ),
    { width: size, height: size },
  );
}
