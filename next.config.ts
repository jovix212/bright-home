import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // Allow a 2 MB logo plus multipart fields; the action enforces the file limit.
      bodySizeLimit: "3mb",
    },
  },
};

export default nextConfig;
