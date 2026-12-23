import type { NextConfig } from "next";

// CLOUDFLARE SWITCH (when migrating to Cloudflare Workers + OpenNext):
// 1. Restore: import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
// 2. Call `initOpenNextCloudflareForDev();` at the bottom of this file.

const nextConfig: NextConfig = {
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
