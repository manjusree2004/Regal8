import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Each signed-in person sees different records, so pages are not cached as one shared screen.
  cacheComponents: false,
  allowedDevOrigins: ["127.0.0.1", "192.168.31.137"],
  experimental: {
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
    serverActions: {
      bodySizeLimit: "2mb",
      allowedOrigins: ["127.0.0.1:3000", "localhost:3000", "192.168.31.137:3000"],
    },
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
