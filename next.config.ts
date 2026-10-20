import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep the isolated local QA server from sharing the user's dev build cache.
  distDir: process.env.BRIGHT_HOME_QA === "1" ? ".next-qa" : ".next",
  experimental: {
    serverActions: {
      // Allow a 2 MB logo plus multipart fields; the action enforces the file limit.
      bodySizeLimit: "3mb",
    },
  },
};

export default nextConfig;
