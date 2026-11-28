import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["sharp"],
  outputFileTracingIncludes: {
    "/api/preview/[id]": ["./public/fonts/**/*"],
    "/api/song/[id]": ["./public/fonts/**/*"],
  },
};

export default nextConfig;
