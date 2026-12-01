import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The round N mark and the "Compiling" label are the development indicator. Hide them on phones during testing.
  // A production build does not show them at all. Real errors still surface while this server is in development.
  devIndicators: false,
  // Each signed-in person sees different records, so pages are not cached as one shared screen.
  cacheComponents: false,
  allowedDevOrigins: ["127.0.0.1", "192.168.31.137", "*.trycloudflare.com"],
  experimental: {
    staleTimes: {
      dynamic: 180,
      static: 180,
    },
    serverActions: {
      bodySizeLimit: "2mb",
      allowedOrigins: ["127.0.0.1:3000", "localhost:3000", "192.168.31.137:3000", "*.trycloudflare.com"],
    },
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
