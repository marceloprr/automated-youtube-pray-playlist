import type { NextConfig } from "next";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH?.replace(/\/$/, "") ?? "";

const nextConfig: NextConfig = {
  ...(basePath ? { basePath } : {}),
  agentRules: false,
  devIndicators: false,
  // The dev server is often reached over the LAN or by IP rather than by name.
  allowedDevOrigins: ["localhost", "127.0.0.1", "*.local"],
};

export default nextConfig;
