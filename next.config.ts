import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The round N mark and the "Compiling" label are the development indicator. Hide them on phones during testing.
  // A production build does not show them at all. Real errors still surface while this server is in development.
  devIndicators: false,
  // Each signed-in person sees different records, so pages are not cached as one shared screen.
  cacheComponents: false,
  allowedDevOrigins: ["127.0.0.1", "192.168.31.137", "*.trycloudflare.com"],
  experimental: {
    // How long the browser reuses a page it already loaded (Back/Forward, revisits, prefetched
    // pages) before asking the server again. Was 180 s for dynamic pages, so one person could see
    // another person's change up to 3 minutes late. 30 s keeps quick back-and-forth instant while
    // other people's changes show within half a minute. Your own saves refresh at once
    // (server actions call revalidatePath).
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
    serverActions: {
      bodySizeLimit: "4mb",
      allowedOrigins: ["127.0.0.1:3000", "localhost:3000", "192.168.31.137:3000", "*.trycloudflare.com"],
    },
  },
  async headers() {
    return [
      {
        // Face library and models (about 21 MB): fetched once per phone, then kept for a week.
        // Bump the folder name if a model ever changes.
        source: "/face/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, immutable" }],
      },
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
